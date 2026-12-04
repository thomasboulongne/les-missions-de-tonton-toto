import { describe, expect, it } from "vitest";
import { getTicks, saveTicks } from "./missionChecks";

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const criteria = ["Le robot fait un carré", "Il sonne", "Il s'arrête"];

describe("mission checks", () => {
  it("starts with nothing ticked", () => {
    expect(getTicks(1, criteria, memoryStore())).toEqual([false, false, false]);
  });

  it("keeps the ticks of each mission apart", () => {
    const store = memoryStore();
    saveTicks(1, criteria, [true, false, true], store);
    expect(getTicks(1, criteria, store)).toEqual([true, false, true]);
    expect(getTicks(2, criteria, store)).toEqual([false, false, false]);
  });

  it("forgets the tick of a criterion Tonton rewrote, and keeps the others", () => {
    const store = memoryStore();
    saveTicks(1, criteria, [true, true, false], store);
    const edited = ["Le robot fait un carré", "Il joue une mélodie", "Il s'arrête"];
    expect(getTicks(1, edited, store)).toEqual([true, false, false]);
  });

  it("ignores saved data it can't read", () => {
    const store = memoryStore();
    store.setItem("mission-checks-1", "{oops");
    expect(getTicks(1, criteria, store)).toEqual([false, false, false]);
    store.setItem("mission-checks-1", JSON.stringify({ not: "a list" }));
    expect(getTicks(1, criteria, store)).toEqual([false, false, false]);
  });

  it("does not throw when the device refuses to save", () => {
    const store = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => saveTicks(1, criteria, [true, false, false], store)).not.toThrow();
  });
});
