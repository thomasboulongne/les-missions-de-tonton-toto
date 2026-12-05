/**
 * Sending a program to the CyberPi, as mBlock's upload mode does (and
 * mbot2-ble, see protocol.ts): upload mode, the file in blocks, each one
 * answered before the next, then a restart, which runs the new program.
 *
 * The connection itself is a Link: Bluetooth in the app or in Chrome, a
 * pretend robot in the tests.
 */
import {
  FrameReader,
  PREPARE,
  RESTART,
  UPLOAD_MODE,
  blocks,
  fileBlock,
  fileHeader,
  padForWire,
  reply,
} from "./protocol";

/** An open connection to the robot. */
export interface Link {
  /** Sends bytes, in as many writes as the connection takes. */
  write(bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

/** What a link reports from the robot. */
export interface LinkEvents {
  received(bytes: Uint8Array): void;
  /** The connection is gone: out of reach, switched off, or restarting. */
  lost(): void;
}

/** A robot picked by the person, ready to connect to (again). */
export interface RobotChoice {
  /** Rejects with a RobotError; with « cancelled » once `signal` aborts. */
  connect(events: LinkEvents, signal?: AbortSignal): Promise<Link>;
}

/** Why sending didn't work, for the page to explain. */
export type Problem =
  /** Neither the app's Bluetooth nor the browser's. */
  | "unsupported"
  /** The app was built before it could talk to the robot. */
  | "appUpdate"
  | "bluetoothOff"
  | "permission"
  /** The person closed the list of robots, or stopped the sending. */
  | "cancelled"
  | "notFound"
  | "noConnection"
  /** Connected, but the robot never answered: on USB power only, or busy with mBlock. */
  | "noReply"
  | "lost"
  | "unknown";

export class RobotError extends Error {
  readonly problem: Problem;

  constructor(problem: Problem, message: string) {
    super(message);
    this.name = "RobotError";
    this.problem = problem;
  }
}

export function problemOf(error: unknown): Problem {
  return error instanceof RobotError ? error.problem : "unknown";
}

/** `promise`, unless `signal` aborts first. */
export function unlessCancelled<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new RobotError("cancelled", "Cancelled."));
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel, { once: true });
    promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", cancel));
  });
}

export interface Timing {
  /** How long to wait for each answer, and how many times to ask. */
  reply: number;
  tries: number;
  /** How long the robot gets to restart by itself, then after being told to. */
  restart: number;
  restartAfterAsking: number;
}

/** mbot2-ble's timings, which work with a real robot. */
const TIMING: Timing = { reply: 3000, tries: 3, restart: 4000, restartAfterAsking: 6000 };

/** What the robot says on its console as it restarts: « PYB: fast reboot ». */
const REBOOT = /PYB:[^\n]*reboot/;

interface Waiting {
  match: (body: Uint8Array) => boolean;
  done: (body: Uint8Array | null) => void;
}

/** One connection to the robot, one program sent. */
export class CyberPi implements LinkEvents {
  private link: Link | null = null;
  private readonly timing: Timing;
  private readonly reader = new FrameReader(
    (body) => this.frame(body),
    (text) => this.text(text),
  );
  private readonly decoder = new TextDecoder();
  /** The end of the robot's console output, to spot a restart in it. */
  private console = "";
  private waiting: Waiting | null = null;
  private restartWaiters: ((restarted: boolean) => void)[] = [];
  /** Why the connection is over, once it is. */
  private ended: "lost" | "cancelled" | null = null;
  private restarted = false;

  constructor(timing: Partial<Timing> = {}) {
    this.timing = { ...TIMING, ...timing };
  }

  async connect(robot: RobotChoice, signal?: AbortSignal) {
    const connecting = robot.connect(this, signal);
    try {
      this.link = await unlessCancelled(connecting, signal);
    } catch (error) {
      // Connected after all, too late.
      connecting.then((link) => link.close()).catch(() => {});
      throw error;
    }
  }

  async close() {
    await this.link?.close().catch(() => {});
  }

  /** Stops at once: whatever was waiting fails with « cancelled ». */
  cancel() {
    this.end("cancelled");
    void this.close();
  }

  received(bytes: Uint8Array) {
    if (!this.ended) this.reader.feed(bytes);
  }

  lost() {
    this.end("lost");
  }

  private end(why: "lost" | "cancelled") {
    if (this.ended) return;
    this.ended = why;
    // The robot drops the connection as it restarts.
    if (why === "lost") this.sawRestart();
    for (const done of this.restartWaiters.splice(0)) done(this.restarted);
    this.waiting?.done(null);
  }

  private endError(what: string) {
    return this.ended === "cancelled"
      ? new RobotError("cancelled", `Cancelled during ${what}.`)
      : new RobotError("lost", `Connection lost during ${what}.`);
  }

  private frame(body: Uint8Array) {
    if (reply.isReady(body)) this.sawRestart();
    if (this.waiting?.match(body)) this.waiting.done(body);
  }

  private text(bytes: Uint8Array) {
    this.console = (this.console + this.decoder.decode(bytes, { stream: true })).slice(-200);
    if (REBOOT.test(this.console)) {
      this.console = "";
      this.sawRestart();
    }
  }

  private sawRestart() {
    this.restarted = true;
    for (const done of this.restartWaiters.splice(0)) done(true);
  }

  /** The answer `match` picks, or null after the wait or once the connection is over. */
  private answer(match: Waiting["match"]): Promise<Uint8Array | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => waiting.done(null), this.timing.reply);
      const waiting: Waiting = {
        match,
        done: (body) => {
          clearTimeout(timer);
          if (this.waiting === waiting) this.waiting = null;
          resolve(body);
        },
      };
      this.waiting = waiting;
    });
  }

  private async write(bytes: Uint8Array, what: string) {
    if (this.ended || !this.link) throw this.endError(what);
    try {
      await this.link.write(bytes);
    } catch (error) {
      if (this.ended || !(error instanceof RobotError)) throw this.endError(what);
      throw error;
    }
  }

  /** Sends a frame and waits for the robot's answer, asking again if it's silent. */
  private async ask(bytes: Uint8Array, match: Waiting["match"], what: string) {
    for (let attempt = 1; attempt <= this.timing.tries; attempt++) {
      // Listening first: the answer can come before the write returns.
      const answer = this.answer(match);
      try {
        await this.write(bytes, what);
      } catch (error) {
        this.waiting?.done(null);
        throw error;
      }
      const body = await answer;
      if (body) return body;
      if (this.ended) throw this.endError(what);
    }
    throw new RobotError("noReply", `No answer from the robot for ${what}.`);
  }

  /** Upload mode, and the robot's console off: mBlock's lines around a file. */
  private async prepare() {
    await this.ask(UPLOAD_MODE, reply.isModeEcho, "upload mode");
    for (const line of PREPARE) await this.ask(line, reply.isScript, "setup");
  }

  /**
   * Sends the program, which the robot runs from its next start.
   * `progress` counts the frames of the file sent so far.
   */
  async upload(source: Uint8Array, progress: (done: number, total: number) => void = () => {}) {
    const data = padForWire(source);
    const parts = blocks(data);
    const total = parts.length + 1;
    // mBlock does it twice.
    await this.prepare();
    await this.prepare();
    await this.ask(fileHeader(data), reply.isFileAck, "the file's header");
    progress(1, total);
    for (const [index, [offset, chunk]] of parts.entries()) {
      await this.ask(fileBlock(offset, chunk), reply.isFileAck, `the block at ${offset}`);
      progress(index + 2, total);
    }
    // Only a restart from now on runs the new program: going into upload
    // mode can restart the robot too, on the program it had.
    this.restarted = false;
    try {
      await this.prepare();
    } catch (error) {
      // Restarting already, with the whole file: what comes next anyway.
      if (!this.restarted) throw error;
    }
  }

  private untilRestart(wait: number): Promise<boolean> {
    if (this.restarted || this.ended) return Promise.resolve(this.restarted);
    return new Promise((resolve) => {
      const done = (restarted: boolean) => {
        clearTimeout(timer);
        resolve(restarted);
      };
      const timer = setTimeout(() => {
        this.restartWaiters = this.restartWaiters.filter((waiter) => waiter !== done);
        resolve(false);
      }, wait);
      this.restartWaiters.push(done);
    });
  }

  /**
   * Restarts the robot on its new program: it usually does by itself after
   * an upload, and is told to otherwise. False if it never seemed to.
   */
  async restart(): Promise<boolean> {
    let restarted = await this.untilRestart(this.timing.restart);
    if (!restarted && !this.ended) {
      // No answer to wait for: the robot restarts at once.
      await this.write(RESTART, "the restart").catch(() => {});
      restarted = await this.untilRestart(this.timing.restartAfterAsking);
    }
    if (this.ended === "cancelled") throw this.endError("the restart");
    return restarted;
  }
}

export type Step =
  | { step: "connecting" }
  | { step: "sending"; done: number; total: number }
  | { step: "restarting" };

export interface SendOptions {
  /** Stops the sending: it then rejects with « cancelled ». */
  signal?: AbortSignal;
  timing?: Partial<Timing>;
}

/**
 * Sends a program to the robot and restarts it. Resolves with whether the
 * restart was seen: if not, the program runs from the robot's next start.
 */
export async function sendProgram(
  robot: RobotChoice,
  python: string,
  onStep: (step: Step) => void,
  { signal, timing }: SendOptions = {},
): Promise<boolean> {
  const cyberpi = new CyberPi(timing);
  onStep({ step: "connecting" });
  await cyberpi.connect(robot, signal);
  const cancel = () => cyberpi.cancel();
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    if (signal?.aborted) cancel();
    await cyberpi.upload(new TextEncoder().encode(python), (done, total) =>
      onStep({ step: "sending", done, total }),
    );
    onStep({ step: "restarting" });
    return await cyberpi.restart();
  } finally {
    signal?.removeEventListener("abort", cancel);
    await cyberpi.close();
  }
}
