import { describe, expect, it } from "vitest";
import { atelierPath, missionFromSearch } from "./atelier";

describe("the atelier's address for a mission", () => {
  it("round-trips a mission id", () => {
    const path = atelierPath(12);
    expect(path).toBe("/atelier?mission=12");
    expect(missionFromSearch(new URL(path, "https://x").searchParams)).toBe(12);
  });

  it("ignores anything that isn't a mission id", () => {
    for (const search of ["", "?mission=", "?mission=0", "?mission=-3", "?mission=1.5", "?mission=abc"]) {
      expect(missionFromSearch(new URLSearchParams(search))).toBeNull();
    }
  });
});
