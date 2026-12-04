import { describe, expect, it } from "vitest";
import {
  chunkKey,
  parseRange,
  RESIZE_SIZES,
  responseWindow,
  snapSize,
} from "./media";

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

describe("snapSize", () => {
  it("rounds sizes up to one of a few widths", () => {
    expect(snapSize("1")).toBe(160);
    expect(snapSize("300")).toBe(320);
    expect(snapSize("320")).toBe(320);
    expect(snapSize("321")).toBe(480);
    expect(snapSize("1024")).toBe(1024);
    expect(snapSize("1536")).toBe(1600);
  });

  it("caps sizes at the largest width", () => {
    expect(snapSize("2000")).toBe(1920);
    expect(snapSize("99999")).toBe(1920);
  });

  it("ignores missing and invalid sizes", () => {
    expect(snapSize(null)).toBeUndefined();
    expect(snapSize("")).toBeUndefined();
    expect(snapSize("0")).toBeUndefined();
    expect(snapSize("-5")).toBeUndefined();
    expect(snapSize("abc")).toBeUndefined();
  });

  it("leaves only a few sizes to store, whatever is asked", () => {
    const sizes = new Set(
      Array.from({ length: 3000 }, (_, i) => snapSize(String(i + 1))),
    );
    expect([...sizes]).toEqual(RESIZE_SIZES);
  });
});
