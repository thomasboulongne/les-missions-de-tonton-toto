import { describe, expect, it } from "vitest";
import {
  BLOCK,
  FrameReader,
  PREPARE,
  RESTART,
  UPLOAD_MODE,
  blocks,
  fileBlock,
  fileHeader,
  frame,
  padForWire,
  reply,
  xor32,
} from "./protocol";

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const bytes = (hexText: string) =>
  new Uint8Array(hexText.match(/../g)?.map((pair) => parseInt(pair, 16)) ?? []);
const text = (value: string) => new TextEncoder().encode(value);

describe("what the robot is sent", () => {
  // Captured from mBlock 5 talking to a CyberPi.
  it("matches mBlock's upload mode frame", () => {
    expect(hex(UPLOAD_MODE)).toBe("f3f603000d00000df4");
  });

  it("matches mBlock's two lines around an upload", () => {
    expect(hex(PREPARE[0])).toBe(
      "f3202d002804000027007472793a0a20202020696d706f727420636f6e6669670a657863" +
        "6570743a0a2020202070617373b5f4",
    );
    expect(hex(PREPARE[1])).toBe(
      "f33c49002804000043007472793a0a20202020636f6e6669672e77726974655f636f6e66" +
        "696728227265706c5f656e61626c65222c2046616c7365290a6578636570743a0a20202020" +
        "7061737389f4",
    );
  });

  // Worked out by hand from the frame layout in protocol.ts.
  it("restarts the robot with machine.reset()", () => {
    expect(hex(RESTART)).toBe(
      "f3172400280400001e00696d706f7274206d616368696e650a6d616368696e652e726573" +
        "657428295bf4",
    );
  });

  it("announces a file with its size, its check and where it goes", () => {
    expect(hex(fileHeader(text("abc\n")))).toBe(
      "f314210001005e011b0000040000006162630a2f666c6173682f5f78785f6d61696e2e70" +
        "7985f4",
    );
  });

  it("sends a file's blocks with where each starts", () => {
    expect(hex(fileBlock(0, text("abc\n")))).toBe("f3010e0001005e020800000000006162630a99f4");
    expect(hex(fileBlock(80, text("xyz!")))).toBe("f3010e0001005e0208005000000078797a2145f4");
  });

  it("checks a file by XORing its 4-byte words, the last one padded with zeros", () => {
    expect(xor32(new Uint8Array([1, 2, 3, 4, 5]))).toBe(0x04030204);
    expect(xor32(new Uint8Array([0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0x80]))).toBe(0x7fffffff);
    expect(xor32(new Uint8Array([0, 0, 0, 0x80]))).toBe(0x80000000);
    expect(xor32(new Uint8Array())).toBe(0);
  });

  it("frames a long body with its length on two bytes", () => {
    const framed = frame(new Uint8Array(300).fill(1));
    expect([...framed.subarray(0, 4)]).toEqual([0xf3, (0xf3 + 44 + 1) & 0xff, 44, 1]);
    expect(framed[304]).toBe(300 & 0xff);
    expect(framed[305]).toBe(0xf4);
    expect(framed).toHaveLength(306);
  });
});

describe("the program's shape on the wire", () => {
  it("ends with blank lines so that 4 bytes are left after whole blocks", () => {
    for (const length of [0, 1, 4, 5, 83, 84, 85, 200, 1000]) {
      const padded = padForWire(new Uint8Array(length).fill(0x41));
      expect(padded.length % BLOCK).toBe(4);
      expect(padded.length - length).toBeLessThan(BLOCK);
      expect(padded.subarray(length).every((byte) => byte === 0x0a)).toBe(true);
    }
  });

  it("splits into 80-byte blocks, then the last 4 bytes", () => {
    const data = padForWire(new Uint8Array(200).fill(0x41));
    const parts = blocks(data);
    expect(parts.map(([offset, chunk]) => [offset, chunk.length])).toEqual([
      [0, 80],
      [80, 80],
      [160, 80],
      [240, 4],
    ]);
    const joined = new Uint8Array(data.length);
    for (const [offset, chunk] of parts) joined.set(chunk, offset);
    expect(joined).toEqual(data);
  });

  it("sends a tiny file in one block", () => {
    expect(blocks(text("ab\n\n"))).toEqual([[0, text("ab\n\n")]]);
  });
});

describe("what the robot sends back", () => {
  // The robot's answer to a script that returned 2, captured from mBlock.
  const ANSWER = bytes("f3020f0028010a0009007b22726574223a327d2ff4");

  function read(chunks: Uint8Array[]) {
    const frames: string[] = [];
    let output = "";
    const decoder = new TextDecoder();
    const reader = new FrameReader(
      (body) => frames.push(hex(body)),
      (piece) => (output += decoder.decode(piece, { stream: true })),
    );
    for (const chunk of chunks) reader.feed(chunk);
    return { frames, output };
  }

  it("finds a frame among the program's output, however the bytes are split", () => {
    const stream = new Uint8Array([...text("hello\n"), ...ANSWER, ...text("PYB: fast reboot\n")]);
    for (const size of [1, 2, 3, 7, 20, stream.length]) {
      const chunks = [];
      for (let i = 0; i < stream.length; i += size) chunks.push(stream.subarray(i, i + size));
      const { frames, output } = read(chunks);
      expect(frames).toEqual(["28010a0009007b22726574223a327d"]);
      expect(output).toBe("hello\nPYB: fast reboot\n");
    }
  });

  it("tells the answers apart", () => {
    const body = (framed: Uint8Array) => framed.subarray(4, framed.length - 2);
    expect(reply.isScript(body(ANSWER))).toBe(true);
    expect(reply.isModeEcho(body(UPLOAD_MODE))).toBe(true);
    expect(reply.isModeEcho(body(ANSWER))).toBe(false);
    expect(reply.isFileAck(new Uint8Array([0x01, 0x00, 0x5e, 0x02, 0x00]))).toBe(true);
    expect(reply.isFileAck(new Uint8Array([0x01, 0x00]))).toBe(false);
    expect(reply.isReady(new Uint8Array([0x08, 0x00]))).toBe(true);
  });

  it("keeps a frame with a wrong check as output", () => {
    const broken = ANSWER.slice();
    broken[broken.length - 2] ^= 1;
    const { frames, output } = read([broken, UPLOAD_MODE]);
    expect(frames).toEqual(["0d0000"]);
    expect(output).toContain('{"ret":2}');
  });

  it("keeps a stray F3 in the output as output", () => {
    const { frames, output } = read([new Uint8Array([0x61, 0xf3, 0x00, 0x00, 0x62]), UPLOAD_MODE]);
    expect(frames).toEqual(["0d0000"]);
    expect(output).toBe("a�\u0000\u0000b");
  });
});
