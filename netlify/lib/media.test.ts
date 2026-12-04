import { describe, expect, it } from "vitest";
import { chunkKey, parseRange, responseWindow } from "./media";

describe("parseRange", () => {
  const size = 1000;

  it("parses the forms players send", () => {
    expect(parseRange("bytes=0-", size)).toEqual({ start: 0, end: 999 });
    expect(parseRange("bytes=0-1", size)).toEqual({ start: 0, end: 1 });
    expect(parseRange("bytes=100-199", size)).toEqual({ start: 100, end: 199 });
    expect(parseRange("bytes=-100", size)).toEqual({ start: 900, end: 999 });
    expect(parseRange("bytes=900-5000", size)).toEqual({
      start: 900,
      end: 999,
    });
  });

  it("ignores missing, malformed and multi ranges", () => {
    expect(parseRange(null, size)).toBeNull();
    expect(parseRange("items=0-1", size)).toBeNull();
    expect(parseRange("bytes=0-1,5-6", size)).toBeNull();
    expect(parseRange("bytes=-", size)).toBeNull();
    expect(parseRange("bytes=5-1", size)).toBeNull();
  });

  it("flags ranges past the end", () => {
    expect(parseRange("bytes=1000-", size)).toBe("unsatisfiable");
    expect(parseRange("bytes=-0", size)).toBe("unsatisfiable");
  });
});

describe("responseWindow", () => {
  it("serves small files whole", () => {
    expect(responseWindow(null, 100, 50_000)).toEqual({
      start: 0,
      end: 99,
      partial: false,
    });
  });

  it("caps each response", () => {
    expect(responseWindow(null, 10_000, 4_000)).toEqual({
      start: 0,
      end: 3_999,
      partial: true,
    });
    expect(responseWindow({ start: 5_000, end: 9_999 }, 10_000, 4_000)).toEqual(
      {
        start: 5_000,
        end: 8_999,
        partial: true,
      },
    );
  });

  it("answers an explicit range with a partial response", () => {
    expect(responseWindow({ start: 0, end: 1 }, 10, 4_000)).toEqual({
      start: 0,
      end: 1,
      partial: true,
    });
  });
});

describe("chunkKey", () => {
  it("sorts chunks in order", () => {
    expect(chunkKey("uploads/a.mp4", 7)).toBe("chunks/uploads/a.mp4/00007");
  });
});
