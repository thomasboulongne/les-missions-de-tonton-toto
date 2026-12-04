import { describe, expect, it } from "vitest";
import { BadRequestError } from "./http";
import {
  oneOf,
  optionalMediaUrl,
  optionalString,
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
});
