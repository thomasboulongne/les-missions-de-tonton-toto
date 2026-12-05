import { describe, expect, it } from "vitest";
import { BadRequestError } from "./http";
import {
  idList,
  oneOf,
  optionalCount,
  optionalMediaUrl,
  optionalProgram,
  optionalString,
  requireBoolean,
  requireId,
  requireString,
  stringArray,
} from "./validate";

describe("validate", () => {
  it("parses ids", () => {
    expect(requireId(3)).toBe(3);
    expect(requireId("12")).toBe(12);
    for (const bad of [
      0,
      -1,
      1.5,
      "abc",
      "",
      null,
      undefined,
      "1; DROP TABLE",
    ]) {
      expect(() => requireId(bad)).toThrow(BadRequestError);
    }
  });

  it("requires non-empty strings within a length", () => {
    expect(requireString("  hi ", "f")).toBe("hi");
    expect(() => requireString("   ", "f")).toThrow(BadRequestError);
    expect(() => requireString(5, "f")).toThrow(BadRequestError);
    expect(() => requireString("abcdef", "f", 3)).toThrow(BadRequestError);
  });

  it("treats empty optional strings as null", () => {
    expect(optionalString(undefined, "f")).toBeNull();
    expect(optionalString(null, "f")).toBeNull();
    expect(optionalString("", "f")).toBeNull();
    expect(optionalString("x", "f")).toBe("x");
  });

  it("validates string lists", () => {
    expect(stringArray(["a", " b "], "f")).toEqual(["a", "b"]);
    expect(() => stringArray("a", "f")).toThrow(BadRequestError);
    expect(() => stringArray(["a", 1], "f")).toThrow(BadRequestError);
  });

  it("validates enums", () => {
    expect(oneOf("easy", "f", ["easy", "expert"] as const)).toBe("easy");
    expect(() => oneOf("hard", "f", ["easy"] as const)).toThrow(
      BadRequestError,
    );
  });

  it("only accepts uploaded media or https links", () => {
    expect(optionalMediaUrl("/images/uploads/1-abc.webp", "f")).toBe(
      "/images/uploads/1-abc.webp",
    );
    expect(optionalMediaUrl("https://example.com/a.png", "f")).toBe(
      "https://example.com/a.png",
    );
    expect(optionalMediaUrl("", "f")).toBeNull();
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "http://example.com/a.png",
      "/images/../admin",
      "/other/path.png",
      "/images/uploads/a b.png",
    ]) {
      expect(() => optionalMediaUrl(bad, "f")).toThrow(BadRequestError);
    }
  });

  it("only takes true or false as booleans", () => {
    expect(requireBoolean(true, "f")).toBe(true);
    expect(requireBoolean(false, "f")).toBe(false);
    for (const bad of ["true", 1, 0, null, undefined]) {
      expect(() => requireBoolean(bad, "f")).toThrow(BadRequestError);
    }
  });

  it("parses lists of distinct ids", () => {
    expect(idList([3, "1", 2], "order")).toEqual([3, 1, 2]);
    expect(idList([], "order")).toEqual([]);
    for (const bad of [null, "1,2", { 0: 1 }, [1, 1], [1, "x"], [0]]) {
      expect(() => idList(bad, "order")).toThrow(BadRequestError);
    }
    expect(() => idList([1, 2, 3], "order", 2)).toThrow(BadRequestError);
  });

  it("takes small counts, or nothing", () => {
    expect(optionalCount(0, "f", 2)).toBe(0);
    expect(optionalCount(2, "f", 2)).toBe(2);
    expect(optionalCount(undefined, "f", 2)).toBeNull();
    expect(optionalCount(null, "f", 2)).toBeNull();
    for (const bad of [3, -1, 1.5, "1", true]) {
      expect(() => optionalCount(bad, "f", 2)).toThrow(BadRequestError);
    }
  });

  it("takes a program from the atelier, or nothing", () => {
    const program = {
      blocks: {
        languageVersion: 0,
        blocks: [{ type: "cyberpi.cyberpi_when_launch", id: "a", x: 0, y: 0 }],
      },
      variables: [{ name: "ma variable", id: "v" }],
    };
    expect(optionalProgram(program, "program")).toBe(program);
    expect(optionalProgram({}, "program")).toEqual({});
    expect(optionalProgram(undefined, "program")).toBeNull();
    expect(optionalProgram(null, "program")).toBeNull();
    for (const bad of [
      "program",
      [program],
      { blocks: [] },
      { blocks: { blocks: {} } },
      { variables: "x" },
    ]) {
      expect(() => optionalProgram(bad, "program")).toThrow(BadRequestError);
    }
    // Hundreds of blocks fit; a megabyte doesn't.
    const huge = { blocks: { blocks: [{ type: "text", fields: { TEXT: "x".repeat(300_000) } }] } };
    expect(() => optionalProgram(huge, "program")).toThrow(/too big/);
  });
});
