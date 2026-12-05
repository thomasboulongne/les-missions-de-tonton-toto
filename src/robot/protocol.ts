/**
 * How mBlock 5 talks to the CyberPi, the mBot2's brain board: the same
 * frames over Bluetooth and over USB. Only what sending a program needs.
 *
 * Ported from mbot2-ble's protocol.py (https://github.com/Coletronix/mbot2-ble,
 * MIT, see LICENSE-mbot2-ble.txt), which uploads programs to a real mBot2,
 * and checked against bytes captured from mBlock (protocol.test.ts).
 *
 * A frame: F3, (F3 + length) & FF, length (2 bytes, little-endian), the
 * body, the sum of the body's bytes & FF, F4. What isn't in a frame is the
 * running program's own output (its print()s, « PYB: fast reboot »).
 */

const HEAD = 0xf3;
const TAIL = 0xf4;

/** Frame bodies longer than this are never the robot's. */
const MAX_BODY = 4096;

const MODE = 0x0d;
const SCRIPT = 0x28;
/** The robot says hello in this frame once it has started. */
const READY = 0x08;
/** A file sent to the robot: header, then blocks. */
const FILE = [0x01, 0x00, 0x5e] as const;

/** Runs Python on the robot without a value back (0x01 would send one back). */
const EXEC = 0x04;

/** Each block of a file: mBlock's size, and the only one the robot is known to take. */
export const BLOCK = 80;

/**
 * Where the program goes. The robot moves it into place when it starts,
 * so the program it runs now stays until then.
 */
export const PROGRAM_PATH = "/flash/_xx_main.py";

export function frame(body: Uint8Array | readonly number[]): Uint8Array {
  const length = body.length;
  if (length > 0xffff) throw new Error("Frame too long");
  const bytes = new Uint8Array(length + 6);
  bytes[0] = HEAD;
  bytes[2] = length & 0xff;
  bytes[3] = length >> 8;
  bytes[1] = (HEAD + bytes[2] + bytes[3]) & 0xff;
  bytes.set(body, 4);
  bytes[length + 4] = sum(body);
  bytes[length + 5] = TAIL;
  return bytes;
}

function sum(bytes: Uint8Array | readonly number[]): number {
  let total = 0;
  for (const byte of bytes) total += byte;
  return total & 0xff;
}

/** Little-endian 16- and 32-bit numbers. */
function le(value: number, size: 2 | 4): number[] {
  const bytes = [];
  for (let i = 0; i < size; i++) bytes.push((value >>> (8 * i)) & 0xff);
  return bytes;
}

/** Puts the robot in upload mode, which it echoes back. */
export const UPLOAD_MODE = frame([MODE, 0x00, 0x00]);

/** Python to run on the robot now. */
export function script(code: string, index = 0): Uint8Array {
  const text = new TextEncoder().encode(code);
  return frame([SCRIPT, EXEC, ...le(index, 2), ...le(text.length, 2), ...text]);
}

/** mBlock's two lines before and after an upload: the robot's console off. */
export const PREPARE = [
  script("try:\n    import config\nexcept:\n    pass"),
  script('try:\n    config.write_config("repl_enable", False)\nexcept:\n    pass'),
];

/** Restarts the robot, which then runs the program it was sent. */
export const RESTART = script("import machine\nmachine.reset()");

/** mBlock's check of a whole file: its 4-byte words XORed together. */
export function xor32(data: Uint8Array): number {
  const words = new Uint8Array(Math.ceil(data.length / 4) * 4);
  words.set(data);
  const view = new DataView(words.buffer);
  let xor = 0;
  for (let i = 0; i < words.length; i += 4) xor ^= view.getUint32(i, true);
  return xor >>> 0;
}

function fileFrame(command: number, payload: number[] | Uint8Array): Uint8Array {
  return frame([...FILE, command, ...le(payload.length, 2), ...payload]);
}

/** Announces a file: where it goes, its size and its check. */
export function fileHeader(data: Uint8Array, path = PROGRAM_PATH): Uint8Array {
  const name = new TextEncoder().encode(path);
  return fileFrame(0x01, [0x00, ...le(data.length, 4), ...le(xor32(data), 4), ...name]);
}

export function fileBlock(offset: number, chunk: Uint8Array): Uint8Array {
  return fileFrame(0x02, [...le(offset, 4), ...chunk]);
}

/**
 * The program with blank lines at the end, so that it splits like mBlock's
 * uploads: whole blocks, then exactly 4 bytes. The robot is known to take
 * a file sent that way, and to stop answering on other last blocks.
 */
export function padForWire(source: Uint8Array): Uint8Array {
  const missing = (((4 - source.length) % BLOCK) + BLOCK) % BLOCK;
  const data = new Uint8Array(source.length + missing);
  data.set(source);
  data.fill(0x0a, source.length);
  return data;
}

/** The file's blocks and where each starts: 80 bytes each, then the last 4. */
export function blocks(data: Uint8Array): [offset: number, chunk: Uint8Array][] {
  if (data.length <= 4) return [[0, data]];
  const end = data.length - 4;
  const parts: [number, Uint8Array][] = [];
  for (let offset = 0; offset < end; offset += BLOCK) {
    parts.push([offset, data.subarray(offset, Math.min(offset + BLOCK, end))]);
  }
  parts.push([end, data.subarray(end)]);
  return parts;
}

/** What the robot sent back, by its frame's body. */
export const reply = {
  /** The echo of UPLOAD_MODE. */
  isModeEcho: (body: Uint8Array) => body.length === 3 && body[0] === MODE,
  /** The answer to a script(). */
  isScript: (body: Uint8Array) => body[0] === SCRIPT,
  /** A file's header or block, received. */
  isFileAck: (body: Uint8Array) => FILE.every((byte, i) => body[i] === byte),
  /** The robot has (re)started. */
  isReady: (body: Uint8Array) => body[0] === READY,
};

/**
 * Splits what comes from the robot into frames and plain text (the
 * program's output), however the bytes arrive.
 */
export class FrameReader {
  private buffer = new Uint8Array(0);
  private readonly onFrame: (body: Uint8Array) => void;
  private readonly onText: (text: Uint8Array) => void;

  constructor(onFrame: (body: Uint8Array) => void, onText: (text: Uint8Array) => void) {
    this.onFrame = onFrame;
    this.onText = onText;
  }

  feed(bytes: Uint8Array) {
    const buffer = new Uint8Array(this.buffer.length + bytes.length);
    buffer.set(this.buffer);
    buffer.set(bytes, this.buffer.length);
    let start = 0;
    while (start < buffer.length) {
      const head = buffer.indexOf(HEAD, start);
      if (head < 0) {
        this.onText(buffer.subarray(start));
        start = buffer.length;
        break;
      }
      if (head > start) this.onText(buffer.subarray(start, head));
      start = head;
      if (buffer.length - start < 4) break;
      const length = buffer[start + 2] | (buffer[start + 3] << 8);
      const valid =
        ((HEAD + buffer[start + 2] + buffer[start + 3]) & 0xff) === buffer[start + 1] &&
        length <= MAX_BODY;
      if (!valid) {
        // An F3 in the program's output, not a frame.
        this.onText(buffer.subarray(start, start + 1));
        start += 1;
        continue;
      }
      if (buffer.length - start < length + 6) break;
      const body = buffer.subarray(start + 4, start + 4 + length);
      if (buffer[start + 4 + length] !== sum(body) || buffer[start + 5 + length] !== TAIL) {
        this.onText(buffer.subarray(start, start + 1));
        start += 1;
        continue;
      }
      this.onFrame(body.slice());
      start += length + 6;
    }
    this.buffer = buffer.slice(start);
  }
}
