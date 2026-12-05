import { describe, expect, it } from "vitest";
import {
  RobotError,
  sendProgram,
  type Link,
  type LinkEvents,
  type RobotChoice,
  type Step,
} from "./cyberpi";
import { FrameReader, PROGRAM_PATH, frame, padForWire, xor32 } from "./protocol";

const PROGRAM = `# Programme écrit par l'atelier de Tonton Toto
import event, time, cyberpi, mbot2

@event.start
def on_start():
    cyberpi.console.println("Bonjour, c'est parti !")
    mbot2.forward(50, 1)
`;

/** Short waits: the pretend robot answers at once, or never. */
const timing = { reply: 30, tries: 3, restart: 40, restartAfterAsking: 40 };

const text = (value: string) => new TextEncoder().encode(value);
const u32 = (bytes: Uint8Array, at: number) =>
  new DataView(bytes.buffer, bytes.byteOffset).getUint32(at, true);

interface Behaviour {
  /** How it restarts once the program is in: by itself, or only when told to. */
  restarts?: "byItself" | "whenTold" | "never";
  /** How a restart shows: a line on its console, a hello frame, or the connection dropping. */
  restartShows?: "console" | "hello" | "drop";
  /** Says « PYB: fast reboot » on going into upload mode the first time. */
  rebootsIntoUploadMode?: boolean;
  /** Ignores this many frames before answering. */
  missesFirst?: number;
  /** Never answers anything. */
  silent?: boolean;
  /** The connection drops once this many blocks of the file are in. */
  dropsAfterBlocks?: number;
  /** Answers after the write returns, not during it. */
  answersLater?: boolean;
}

/** A CyberPi as mbot2-ble describes it, behind a pretend connection. */
class PretendRobot implements RobotChoice {
  /** The bodies of the frames it was sent. */
  readonly frames: Uint8Array[] = [];
  file = { path: "", size: 0, xor: 0, data: new Uint8Array() };
  blocksIn = 0;
  toldToRestart = false;
  restarted = false;
  closed = false;
  private events: LinkEvents | null = null;
  private connected = false;
  private fileDone = false;
  private modeFrames = 0;
  private readonly reader = new FrameReader(
    (body) => this.frame(body),
    () => {},
  );
  private readonly behaviour: Behaviour;

  constructor(behaviour: Behaviour = {}) {
    this.behaviour = { restarts: "byItself", restartShows: "console", ...behaviour };
  }

  async connect(events: LinkEvents): Promise<Link> {
    this.events = events;
    this.connected = true;
    return {
      write: async (bytes) => {
        if (!this.connected) throw new Error("GATT Server is disconnected.");
        this.reader.feed(bytes);
      },
      close: async () => {
        this.closed = true;
        this.connected = false;
      },
    };
  }

  /** What the robot sends, in small pieces as Bluetooth notifications do. */
  private send(bytes: Uint8Array) {
    const deliver = () => {
      for (let i = 0; i < bytes.length; i += 7) {
        if (this.connected) this.events?.received(bytes.slice(i, i + 7));
      }
    };
    if (this.behaviour.answersLater) setTimeout(deliver, 1);
    else deliver();
  }

  private drop() {
    this.connected = false;
    this.events?.lost();
  }

  private restart() {
    this.restarted = true;
    const shows = this.behaviour.restartShows;
    if (shows === "console") this.send(text("\r\nPYB: fast reboot\r\n"));
    else if (shows === "hello") this.send(frame([0x08, 0x00, 0x01]));
    else this.drop();
  }

  private frame(body: Uint8Array) {
    this.frames.push(body);
    if (this.behaviour.silent) return;
    if (this.behaviour.missesFirst) {
      this.behaviour.missesFirst--;
      return;
    }
    const kind = body[0];
    if (kind === 0x0d) {
      this.modeFrames++;
      if (this.fileDone && this.behaviour.restarts === "byItself") {
        // mBlock's lines after the file are where a real robot restarts.
        if (this.behaviour.restartShows === "drop") return this.drop();
        this.send(frame(body));
        return this.restart();
      }
      this.send(frame(body));
      if (this.modeFrames === 1 && this.behaviour.rebootsIntoUploadMode) {
        this.send(text("PYB: fast reboot\r\n"));
      }
    } else if (kind === 0x28) {
      const code = new TextDecoder().decode(body.subarray(6));
      if (code.includes("machine.reset()")) {
        this.toldToRestart = true;
        if (this.behaviour.restarts !== "never") this.restart();
        return;
      }
      const result = text('{"ret":None}');
      this.send(frame([0x28, body[1], body[2], body[3], result.length, 0, ...result]));
    } else if (kind === 0x01) {
      const command = body[3];
      if (command === 0x01) {
        this.file = {
          size: u32(body, 7),
          xor: u32(body, 11),
          path: new TextDecoder().decode(body.subarray(15)),
          data: new Uint8Array(u32(body, 7)),
        };
      } else {
        this.file.data.set(body.subarray(10), u32(body, 6));
        this.blocksIn++;
        if (this.blocksIn === this.behaviour.dropsAfterBlocks) return this.drop();
        if (u32(body, 6) + body.length - 10 === this.file.size) this.fileDone = true;
      }
      this.send(frame([0x01, 0x00, 0x5e, command, 0x00, 0x00]));
    }
  }

  /** How many times it was sent the frame for upload mode. */
  get uploadModeFrames() {
    return this.frames.filter((body) => body[0] === 0x0d).length;
  }
}

async function send(robot: RobotChoice, signal?: AbortSignal) {
  const steps: Step[] = [];
  const result = await sendProgram(robot, PROGRAM, (step) => steps.push(step), {
    timing,
    signal,
  });
  return { result, steps };
}

async function problemOf(sending: Promise<unknown>) {
  const error = await sending.then(
    () => null,
    (error: unknown) => error,
  );
  expect(error).toBeInstanceOf(RobotError);
  return (error as RobotError).problem;
}

describe("sending a program to the robot", () => {
  it("puts the whole program where mBlock does, then the robot restarts on it", async () => {
    const robot = new PretendRobot();
    const { result, steps } = await send(robot);
    expect(result).toBe(true);
    const sent = padForWire(text(PROGRAM));
    expect(robot.file.path).toBe(PROGRAM_PATH);
    expect(robot.file.size).toBe(sent.length);
    expect(robot.file.xor).toBe(xor32(sent));
    expect(robot.file.data).toEqual(sent);
    expect(robot.restarted).toBe(true);
    expect(robot.toldToRestart).toBe(false);
    expect(robot.closed).toBe(true);
    const total = Math.ceil((sent.length - 4) / 80) + 2;
    expect(steps).toEqual([
      { step: "connecting" },
      ...Array.from({ length: total }, (_, i) => ({ step: "sending", done: i + 1, total })),
      { step: "restarting" },
    ]);
  });

  it("goes into upload mode twice before the file, as mBlock does, and once after", async () => {
    const robot = new PretendRobot();
    await send(robot);
    expect(robot.uploadModeFrames).toBe(3);
    const kinds = robot.frames.map((body) => body[0]);
    expect(kinds.slice(0, 7)).toEqual([0x0d, 0x28, 0x28, 0x0d, 0x28, 0x28, 0x01]);
  });

  it("sees a restart in a hello from the robot, or in the connection dropping", async () => {
    for (const restartShows of ["hello", "drop"] as const) {
      const robot = new PretendRobot({ restartShows });
      expect((await send(robot)).result).toBe(true);
      expect(robot.toldToRestart).toBe(false);
    }
  });

  it("tells the robot to restart when it doesn't by itself", async () => {
    const robot = new PretendRobot({ restarts: "whenTold", restartShows: "drop" });
    expect((await send(robot)).result).toBe(true);
    expect(robot.toldToRestart).toBe(true);
  });

  it("says so when the robot never seems to restart", async () => {
    const robot = new PretendRobot({ restarts: "never" });
    expect((await send(robot)).result).toBe(false);
    expect(robot.toldToRestart).toBe(true);
    expect(robot.file.data).toEqual(padForWire(text(PROGRAM)));
  });

  it("doesn't count a restart into upload mode, which runs the old program", async () => {
    const robot = new PretendRobot({ rebootsIntoUploadMode: true, restarts: "whenTold" });
    expect((await send(robot)).result).toBe(true);
    expect(robot.toldToRestart).toBe(true);
  });

  it("asks again when the robot misses a frame", async () => {
    const robot = new PretendRobot({ missesFirst: 1 });
    expect((await send(robot)).result).toBe(true);
    expect(robot.uploadModeFrames).toBe(4);
    expect(robot.file.data).toEqual(padForWire(text(PROGRAM)));
  });

  it("takes answers that come after the write is done", async () => {
    const robot = new PretendRobot({ answersLater: true });
    expect((await send(robot)).result).toBe(true);
    expect(robot.file.data).toEqual(padForWire(text(PROGRAM)));
  });

  it("gives up when the robot never answers", async () => {
    const robot = new PretendRobot({ silent: true });
    expect(await problemOf(send(robot))).toBe("noReply");
    expect(robot.frames).toHaveLength(3);
    expect(robot.closed).toBe(true);
  });

  it("stops when the connection drops in the middle of the file", async () => {
    const robot = new PretendRobot({ dropsAfterBlocks: 2 });
    expect(await problemOf(send(robot))).toBe("lost");
    expect(robot.toldToRestart).toBe(false);
  });

  it("stops at once when cancelled, and closes the connection", async () => {
    const robot = new PretendRobot({ answersLater: true });
    const controller = new AbortController();
    const sending = sendProgram(
      robot,
      PROGRAM,
      (step) => {
        if (step.step === "sending" && step.done === 2) controller.abort();
      },
      { timing, signal: controller.signal },
    );
    expect(await problemOf(sending)).toBe("cancelled");
    const framesThen = robot.frames.length;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(robot.frames).toHaveLength(framesThen);
    expect(robot.closed).toBe(true);
    expect(robot.toldToRestart).toBe(false);
  });

  it("stops waiting for a connection when cancelled, and closes it if it comes", async () => {
    let connected: (link: Link) => void = () => {};
    const link = { closed: false, write: async () => {}, close: async () => {} };
    link.close = async () => {
      link.closed = true;
    };
    const slow: RobotChoice = { connect: () => new Promise((resolve) => (connected = resolve)) };
    const controller = new AbortController();
    const sending = send(slow, controller.signal);
    controller.abort();
    expect(await problemOf(sending)).toBe("cancelled");
    connected(link);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(link.closed).toBe(true);
  });

  it("passes on why connecting failed", async () => {
    const failing: RobotChoice = {
      connect: async () => {
        throw new RobotError("bluetoothOff", "Bluetooth is off.");
      },
    };
    expect(await problemOf(send(failing))).toBe("bluetoothOff");
  });
});
