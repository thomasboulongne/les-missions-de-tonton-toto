import { describe, expect, it } from "vitest";
import { ALL_BLOCKS, isKnownBlock, normalizeLabel, templateRegExp } from "../missions/blocks";
import {
  BLOCK_SPECS,
  CATEGORIES,
  STYLES,
  defaultLabel,
  isBlockSpec,
  mblockLabel,
  type BlockSpec,
  type ScratchBlock,
} from "./catalog";
import {
  IF_REPEAT_MESSAGE,
  MBLOCK_IF_REPEAT_MESSAGE,
  MBLOCK_MESSAGES as MSG,
  PLAIN_MESSAGES,
} from "./messages";

const ALL = CATEGORIES.flatMap((category) => category.blocks);

/** Scratch's own blocks as mBlock labels them, slots shown as "x". */
const SCRATCH_LABELS: Record<string, string> = {
  control_wait: MSG.CONTROL_WAIT,
  control_repeat: MSG.CONTROL_REPEAT,
  control_forever: MSG.CONTROL_FOREVER,
  control_if: MSG.CONTROL_IF,
  control_if_else: `${MSG.CONTROL_IF} ${MSG.CONTROL_ELSE}`,
  control_wait_until: MSG.CONTROL_WAITUNTIL,
  control_repeat_until: MSG.CONTROL_REPEATUNTIL,
  control_if_repeat_new: MBLOCK_IF_REPEAT_MESSAGE,
  control_stop: `${MSG.CONTROL_STOP} ${MSG.CONTROL_STOP_ALL}`,
  event_whenbroadcastreceived: MSG.EVENT_WHENBROADCASTRECEIVED,
  event_broadcast: MSG.EVENT_BROADCAST,
  operator_random: MSG.OPERATORS_RANDOM,
  operator_gt: MSG.OPERATORS_GT,
  operator_lt: MSG.OPERATORS_LT,
  operator_equals: MSG.OPERATORS_EQUALS,
  operator_and: MSG.OPERATORS_AND,
  operator_or: MSG.OPERATORS_OR,
  operator_not: MSG.OPERATORS_NOT,
  data_setvariableto: MSG.DATA_SETVARIABLETO,
  data_changevariableby: MSG.DATA_CHANGEVARIABLEBY,
  data_showvariable: MSG.DATA_SHOWVARIABLE,
  data_hidevariable: MSG.DATA_HIDEVARIABLE,
};

/** Each block of the palette as mBlock shows it, which the missions quote. */
function label(block: BlockSpec | ScratchBlock): string {
  if (isBlockSpec(block)) return mblockLabel(block);
  const message = SCRATCH_LABELS[block.type];
  if (!message) throw new Error(`No label for ${block.type}`);
  return message.replace(/%\d/g, "x");
}

describe("the editor's blocks", () => {
  it("are the 56 blocks of the missions, each once", () => {
    expect(ALL).toHaveLength(56);
    expect(new Set(ALL.map((block) => block.type)).size).toBe(56);
    expect(ALL).toHaveLength(ALL_BLOCKS.length);
  });

  it.each(ALL.map((block) => [block.type, block] as const))(
    "%s reads like a block the mission hints quote",
    (_, block) => {
      expect(isKnownBlock(label(block))).toBe(true);
    },
  );

  it.each(ALL_BLOCKS)("the mission block « %s » is in the palette", (template) => {
    const pattern = templateRegExp(template);
    const labels = ALL.map(label).map(normalizeLabel);
    expect(labels.some((text) => pattern.test(text))).toBe(true);
  });

  it("use a block style that exists, and only mBlock's colours", () => {
    for (const category of CATEGORIES) {
      expect(STYLES[category.style], category.name).toBeDefined();
    }
    for (const { primary, secondary, tertiary } of Object.values(STYLES)) {
      for (const colour of [primary, secondary, tertiary]) {
        expect(colour).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });

  it("name each slot of a label in its arguments, and each argument in its label", () => {
    for (const block of BLOCK_SPECS.values()) {
      for (const label of [block.label, block.mblock ?? block.label]) {
        const slots = [...label.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
        expect(slots.sort(), block.type).toEqual(Object.keys(block.args).sort());
      }
    }
  });

  it("keep the slots of Scratch's blocks where the atelier rewords them", () => {
    const slots = (message: string) => (message.match(/%\d/g) ?? []).sort();
    for (const [key, message] of Object.entries(PLAIN_MESSAGES)) {
      expect(MSG[key], key).toBeDefined();
      expect(slots(message), key).toEqual(slots(MSG[key]));
    }
    expect(slots(IF_REPEAT_MESSAGE)).toEqual(slots(MBLOCK_IF_REPEAT_MESSAGE));
  });

  it("start menus on one of their own choices", () => {
    for (const block of BLOCK_SPECS.values()) {
      for (const [name, arg] of Object.entries(block.args)) {
        if (arg.kind !== "menu" && arg.kind !== "dropdown") continue;
        const values = arg.options.map(([, value]) => value);
        expect(values, `${block.type} ${name}`).toContain(arg.value);
      }
    }
  });

  it("read in plain French, with mBlock's words kept for the mission hints", () => {
    const block = (type: string) => BLOCK_SPECS.get(type)!;
    const both = (type: string) => [defaultLabel(block(type)), mblockLabel(block(type))];
    expect(both("mbot2.mbot2_move_direction_with_time")).toEqual([
      "avancer à 50 tr/min pendant 1 secondes",
      "avancer à 50 tr/min pendant 1 secondes",
    ]);
    expect(both("mbot2.mbot2_encoder_motor_stop")).toEqual([
      "arrêter les deux moteurs",
      "arrêter le moteur encodeur tout",
    ]);
    expect(both("cyberpi.cyberpi_direction_key_press")).toEqual([
      "joystick appuyé au milieu ?",
      "joystick milieu appuyé ?",
    ]);
    expect(both("cyberpi.cyberpi_shaked_value")).toEqual([
      "intensité de la secousse",
      "force de secousse",
    ]);
    expect(both("cyberpi.cyberpi_led_off_2")).toEqual([
      "éteindre toutes les LED",
      "éteindre la LED tous",
    ]);
    expect(both("cyberpi.cyberpi_display_clear")).toEqual(["effacer l’écran", "effacer l’écran"]);
  });
});
