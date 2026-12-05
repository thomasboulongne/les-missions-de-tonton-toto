import { describe, expect, it } from "vitest";
import type { Program } from "../types";
import { blockCount, blocksText, programKey, readProgram, writeProgram } from "./saved";

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const number = (id: string, value: number) => ({
  shadow: { type: "math_number", id, fields: { NUM: value } },
});

/** « lorsque CyberPi démarre », then 4 times: move forward, turn left. */
const square: Program = {
  blocks: {
    blocks: [
      {
        type: "cyberpi.cyberpi_when_launch",
        id: "start",
        next: {
          block: {
            type: "control_repeat",
            id: "loop",
            inputs: {
              TIMES: number("times", 4),
              SUBSTACK: {
                block: {
                  type: "mbot2.mbot2_move_direction_with_time",
                  id: "move",
                  fields: { DIRECTION: "forward" },
                  inputs: { POWER: number("power", 50), TIME: number("time", 1) },
                  next: {
                    block: {
                      type: "mbot2.mbot2_cw_and_ccw_with_angle",
                      id: "turn",
                      fields: { fieldMenu_1: "cw" },
                      inputs: { ANGLE: number("angle", 90) },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  },
  variables: [{ name: "ma variable", id: "var" }],
};

describe("programs kept by the atelier", () => {
  it("keeps one program per mission, apart from the sandbox's", () => {
    const store = memoryStore();
    writeProgram(2, square, store);
    expect(readProgram(2, store)).toEqual(square);
    expect(readProgram(3, store)).toBeNull();
    expect(readProgram(null, store)).toBeNull();
    // The sandbox keeps the name it had before missions had programs.
    expect([...store.data.keys()]).toEqual(["atelier-programme-mission-2"]);
    expect(programKey(undefined)).toBe("atelier-programme");
  });

  it("reads nothing from a broken or foreign value", () => {
    const store = memoryStore();
    for (const value of ["{oops", "[]", "42", '"texte"', '{"blocks":[]}', '{"variables":{}}']) {
      store.data.set(programKey(5), value);
      expect(readProgram(5, store)).toBeNull();
    }
    store.data.set(programKey(5), "{}");
    expect(readProgram(5, store)).toEqual({});
  });

  it("counts the blocks he placed, not the values in their slots", () => {
    expect(blockCount(square)).toBe(4);
    expect(blockCount({})).toBe(0);
    expect(blockCount(null)).toBe(0);
    // A reporter dropped in a slot counts; the value it hides doesn't.
    const timer: Program = {
      blocks: {
        blocks: [
          {
            type: "control_wait",
            inputs: {
              DURATION: {
                shadow: { type: "math_number", fields: { NUM: 1 } },
                block: { type: "cyberpi.cyberpi_timer" },
              },
            },
          },
          { type: "cyberpi.cyberpi_display_clear" },
        ],
      },
    };
    expect(blockCount(timer)).toBe(3);
  });

  it("says how many blocks in French", () => {
    expect(blocksText(1)).toBe("1 bloc");
    expect(blocksText(12)).toBe("12 blocs");
  });
});
