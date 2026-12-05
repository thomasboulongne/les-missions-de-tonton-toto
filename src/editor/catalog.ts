/**
 * The blocks of the editor, as mBlock 5 shows them for the mBot2: CyberPi
 * with the mBot2 shield, ultrasonic sensor 2 and quad RGB sensor extensions,
 * already loaded. Labels, menus, default values, colours and block types
 * (opcodes) were copied from ide.mblock.cc in French, December 2026, so the
 * nephew sees the same blocks as in mBlock's docs and examples.
 *
 * Where mBlock's French reads badly (« force de secousse », « arrêter le
 * moteur encodeur tout »), the label is plain French and `mblock` keeps
 * mBlock's words, for menu choices too: the mission hints quote those,
 * since he builds the missions in mBlock.
 *
 * This file is plain data: the editor turns it into Blockly blocks and a
 * toolbox (blockly.ts), and the tests check it against the mission block
 * list (src/missions/blocks.ts).
 *
 * Label syntax: `[NAME]` is the argument NAME of `args`, in mBlock's own
 * argument names, which python.ts reads back.
 */

export type Shape =
  /** Starts a script: « lorsque CyberPi démarre ». */
  | "hat"
  /** A puzzle piece that stacks: « effacer l'écran ». */
  | "stack"
  /** A round reporter: « chronomètre (s) ». */
  | "reporter"
  /** A hexagonal condition: « bouton A pressé ? ». */
  | "boolean";

/**
 * A menu choice: what the atelier shows, the value mBlock's Python reads,
 * and mBlock's own words for it when they differ.
 */
export type Option = readonly [label: string, value: string, mblock?: string];

export type Arg =
  /** A white round slot for a number. */
  | { kind: "number"; value: number | "" }
  /** A white round slot for text. */
  | { kind: "text"; value: string }
  /** A round slot with a colour swatch. */
  | { kind: "colour"; value: string }
  /** A round slot with a piano to pick a note (60 = middle C). */
  | { kind: "note"; value: number }
  /** A menu drawn into the block itself (mBlock's "fieldMenu"). */
  | { kind: "dropdown"; options: readonly Option[]; value: string }
  /**
   * A menu in a round slot that also takes a reporter (mBlock's
   * "inputMenu"): its own small block, which Blockly calls a shadow.
   */
  | { kind: "menu"; options: readonly Option[]; value: string };

export type Icon = "cyberpi" | "mbot2" | "ultrasonic" | "quadrgb";

export interface BlockSpec {
  /** mBlock's block type, prefix included: "cyberpi.cyberpi_set_volume". */
  type: string;
  shape: Shape;
  /** The extension's picture at the start of the block, as in mBlock. */
  icon: Icon;
  label: string;
  /** mBlock's words for the block, when the label reads better than them. */
  mblock?: string;
  args: Readonly<Record<string, Arg>>;
}

/**
 * A block of Scratch itself (control, operators…), already defined by the
 * block library. The toolbox only gives its default values.
 */
export interface ScratchBlock {
  type: string;
  /** Default values of the round slots, by input name. */
  inputs?: Readonly<Record<string, Arg>>;
}

export interface BlockStyle {
  /** The block. */
  primary: string;
  /** Menus and slots inside the block. */
  secondary: string;
  /** The block's outline. */
  tertiary: string;
}

export interface Category {
  /** mBlock's category name in French. */
  name: string;
  id: string;
  /** The Blockly block style of its blocks, see STYLES. */
  style: string;
  /** The picture next to the name, for the robot's own categories. */
  icon?: Icon;
  blocks: readonly (BlockSpec | ScratchBlock)[];
  /** Built when opened: the variables the nephew made. */
  custom?: "VARIABLE";
}

/** mBlock's colours, by Blockly block style. */
export const STYLES: Readonly<Record<string, BlockStyle>> = {
  cyberpi_audio: { primary: "#AB47BC", secondary: "#9B3EAB", tertiary: "#8A3798" },
  cyberpi_led: { primary: "#9300D8", secondary: "#8400C2", tertiary: "#7600AD" },
  cyberpi_display: { primary: "#6739B6", secondary: "#5D33A4", tertiary: "#522E92" },
  cyberpi_sensing: { primary: "#FF6F00", secondary: "#E66400", tertiary: "#CC5900" },
  mbot2: { primary: "#05A6FF", secondary: "#0097EA", tertiary: "#0086D0" },
  mbuild: { primary: "#0AAD80", secondary: "#099C73", tertiary: "#088A66" },
  // Scratch's own categories, the same in mBlock as in Scratch 3.
  event: { primary: "#FFBF00", secondary: "#E6AC00", tertiary: "#CC9900" },
  control: { primary: "#FFAB19", secondary: "#EC9C13", tertiary: "#CF8B17" },
  operators: { primary: "#59C059", secondary: "#46B946", tertiary: "#389438" },
  data: { primary: "#FF8C1A", secondary: "#FF8000", tertiary: "#DB6E00" },
};

const number = (value: number | ""): Arg => ({ kind: "number", value });
const text = (value: string): Arg => ({ kind: "text", value });
/** A menu in the block; mBlock shows `value`, or else the first choice. */
const dropdown = (options: Option[], value = options[0][1]): Arg => ({
  kind: "dropdown",
  options,
  value,
});
/** A menu in a slot; mBlock shows `value`, or else the first choice. */
const menu = (options: Option[], value = options[0][1]): Arg => ({
  kind: "menu",
  options,
  value,
});

/** mBuild modules chained on one port are numbered 1 to 8. */
const MODULE_INDEX = menu([
  ...Array.from({ length: 8 }, (_, i) => [`${i + 1}`, `${i + 1}`] as const),
]);

const LEDS = menu([
  ["toutes les LED", "all", "tous"],
  ["la LED 1", "1", "1"],
  ["la LED 2", "2", "2"],
  ["la LED 3", "3", "3"],
  ["la LED 4", "4", "4"],
  ["la LED 5", "5", "5"],
]);

const SOUNDS = menu([
  ["salut", "hi"],
  ["au revoir", "bye"],
  ["yeah", "yeah"],
  ["wow", "wow"],
  ["rire", "laugh"],
  ["hum", "hum"],
  ["triste", "sad"],
  ["soupir", "sigh"],
  ["agacé", "annoyed", "ennuyé"],
  ["en colère", "angry"],
  ["surpris", "surprised"],
  ["miam", "yummy", "délicieux"],
  ["curieux", "curious"],
  ["gêné", "embarrassed", "embarrassé"],
  ["prêt", "ready"],
  ["sprint", "sprint"],
  ["somnolent", "sleepy"],
  ["miaou", "meow"],
  ["démarrage", "start"],
  ["interrupteur", "switch"],
  ["bips", "beeps"],
  ["bourdonnement", "buzzing"],
  ["saut", "jump", "saute"],
  ["niveau supérieur", "level-up"],
  ["énergie faible", "low-energy", "niveau d'énergie bas"],
  ["notification", "prompt-tone", "message"],
  ["bonne réponse", "right", "droite"],
  ["mauvaise réponse", "wrong", "faux"],
  ["sonnerie", "ring"],
  ["score", "score"],
  ["réveil", "wake"],
  ["avertissement", "warning"],
  ["bruit de métal", "metal-clash"],
  ["verres qui trinquent", "glass-clink", "cloche"],
  ["gonflage", "inflator", "Gonflage"],
  ["eau qui coule", "running-water"],
  ["mouvement d'horloge", "clockwork"],
  ["clic", "click"],
  ["courant électrique", "current", "intensité"],
  ["bruit de bois", "wood-hit"],
  ["fer", "iron"],
  ["chute", "drop", "laisser tomber"],
  ["bulle", "bubble"],
  ["vague", "wave"],
  ["magie", "magic"],
  ["magie-2", "spitfire"],
  ["battement de cœur", "heartbeat"],
]);

const JOYSTICK: Option[] = [
  ["poussé vers le haut ↑", "up", "tiré↑"],
  ["poussé vers le bas ↓", "down", "tiré↓"],
  ["poussé à gauche ←", "left", "tiré←"],
  ["poussé à droite →", "right", "tiré→"],
  ["appuyé au milieu", "middle", "milieu appuyé"],
];

const LINE_COLOURS: Option[] = [
  ["blanc", "white"],
  ["rouge", "red"],
  ["vert", "green"],
  ["bleu", "blue"],
  ["jaune", "yellow"],
  ["cyan", "cyan"],
  ["violet", "purple"],
  ["noir", "black"],
];

const DIRECTIONS = dropdown([
  ["avancer", "forward"],
  ["reculer", "backward"],
  ["tourner à gauche", "turn_left"],
  ["tourner à droite", "turn_right"],
]);

const cyberpi = (
  name: string,
  shape: Shape,
  label: string,
  args: Record<string, Arg> = {},
  mblock?: string,
): BlockSpec => ({ type: `cyberpi.${name}`, shape, icon: "cyberpi", label, mblock, args });

export const CATEGORIES: readonly Category[] = [
  {
    name: "Audio",
    id: "audio",
    style: "cyberpi_audio",
    icon: "cyberpi",
    blocks: [
      cyberpi("cyberpi_play_audio_until_3", "stack", "lire le son [file_name] jusqu'à la fin", {
        file_name: SOUNDS,
      }),
      cyberpi(
        "cyberpi_play_music_with_tone_and_note_2",
        "stack",
        "jouer la note [number_1] pendant [number_2] temps",
        { number_1: { kind: "note", value: 60 }, number_2: number(0.25) },
      ),
      cyberpi(
        "cyberpi_play_buzzer_tone_with_time",
        "stack",
        "jouer la fréquence [number_1] Hz pendant [number_2] secondes",
        { number_1: number(700), number_2: number(1) },
      ),
      cyberpi("cyberpi_set_volume", "stack", "régler le volume à [number_1] %", {
        number_1: number(30),
      }),
    ],
  },
  {
    name: "LED",
    id: "led",
    style: "cyberpi_led",
    icon: "cyberpi",
    blocks: [
      cyberpi(
        "cyberpi_play_led_animation_until",
        "stack",
        "jouer l'animation LED [LED_animation] jusqu'à la fin",
        {
          LED_animation: dropdown([
            ["arc-en-ciel", "rainbow", "Arc-en-ciel"],
            ["embruns", "spoondrift", "Spindrift"],
            ["météore (bleu)", "meteor_blue"],
            ["météore (vert)", "meteor_green"],
            ["flash (rouge)", "flash_red", "flash hélium (rouge)"],
            ["flash (orange)", "flash_orange", "flash hélium (orange)"],
            ["luciole", "firefly", "Luciole"],
          ]),
        },
      ),
      // « mettre toutes les LED en rouge », not mBlock's « mettre la LED
      // tous en rouge ».
      cyberpi(
        "cyberpi_led_show_single_with_color_and_time_2",
        "stack",
        "mettre [fieldMenu_1] en [color_1] pendant [number_3] secondes",
        {
          fieldMenu_1: LEDS,
          color_1: { kind: "colour", value: "#d0021b" },
          number_3: number(1),
        },
        "mettre la LED [fieldMenu_1] en [color_1] pendant [number_3] secondes",
      ),
      cyberpi(
        "cyberpi_led_show_single_with_color_2",
        "stack",
        "mettre [fieldMenu_1] en [color_1]",
        { fieldMenu_1: LEDS, color_1: { kind: "colour", value: "#d0021b" } },
        "mettre la LED [fieldMenu_1] en [color_1]",
      ),
      cyberpi(
        "cyberpi_led_off_2",
        "stack",
        "éteindre [fieldMenu_1]",
        { fieldMenu_1: LEDS },
        "éteindre la LED [fieldMenu_1]",
      ),
    ],
  },
  {
    name: "Affichage",
    id: "display",
    style: "cyberpi_display",
    icon: "cyberpi",
    blocks: [
      cyberpi(
        "cyberpi_display_println",
        "stack",
        "afficher le texte [string_2] et sauter une ligne",
        { string_2: text("makeblock") },
      ),
      cyberpi("cyberpi_display_print", "stack", "afficher le texte [string_2]", {
        string_2: text("makeblock"),
      }),
      // mBlock writes this one with a curly apostrophe.
      cyberpi("cyberpi_display_clear", "stack", "effacer l’écran"),
    ],
  },
  {
    name: "Détection de mouvement",
    id: "motion",
    style: "cyberpi_sensing",
    icon: "cyberpi",
    blocks: [
      cyberpi("cyberpi_detect_attitude", "boolean", "[tilt] ?", {
        tilt: dropdown([
          ["incliné vers l'avant", "tiltforward"],
          ["incliné vers l'arrière", "tiltback"],
          ["incliné à gauche", "tiltleft"],
          ["incliné à droite", "tiltright"],
          ["écran vers le haut", "faceup"],
          ["écran vers le bas", "facedown"],
        ]),
      }),
      cyberpi(
        "cyberpi_shaked_value",
        "reporter",
        "intensité de la secousse",
        {},
        "force de secousse",
      ),
    ],
  },
  {
    name: "Capteurs",
    id: "sensors",
    style: "cyberpi_sensing",
    icon: "cyberpi",
    blocks: [
      cyberpi(
        "cyberpi_button_press",
        "boolean",
        "bouton [fieldMenu_1] pressé ?",
        { fieldMenu_1: dropdown([["A", "a"], ["B", "b"], ["n'importe quel bouton", "any_button"]]) },
        "bouton [fieldMenu_1] pressé?",
      ),
      cyberpi("cyberpi_direction_key_press", "boolean", "joystick [fieldMenu_1] ?", {
        fieldMenu_1: dropdown(
          [
            ...JOYSTICK,
            ["poussé dans n'importe quelle direction", "any_direction", "n'importe quelle direction"],
          ],
          "middle",
        ),
      }),
      cyberpi("cyberpi_loudness", "reporter", "volume sonore"),
      cyberpi("cyberpi_brightness", "reporter", "intensité de la lumière ambiante"),
      // The same word as « réinitialiser le chronomètre », and as Scratch.
      cyberpi("cyberpi_timer_get", "reporter", "chronomètre (s)", {}, "minuterie (s)"),
      cyberpi("cyberpi_timer_reset", "stack", "réinitialiser le chronomètre"),
    ],
  },
  {
    name: "Évènements",
    id: "events",
    style: "event",
    blocks: [
      cyberpi("cyberpi_when_launch", "hat", "lorsque CyberPi démarre"),
      cyberpi("cyberpi_when_button_press", "hat", "lorsque le bouton [fieldMenu_2] est pressé", {
        fieldMenu_2: dropdown([["A", "a"], ["B", "b"]]),
      }),
      cyberpi(
        "cyberpi_when_direction_key_press",
        "hat",
        "lorsque le joystick est [fieldMenu_2]",
        { fieldMenu_2: dropdown([...JOYSTICK]) },
        "quand joystick [fieldMenu_2]",
      ),
      cyberpi(
        "cyberpi_when_detect_attitude",
        "hat",
        "lorsque CyberPi est [tilt]",
        {
          tilt: dropdown([
            ["incliné à gauche", "is_tiltleft"],
            ["incliné à droite", "is_tiltright"],
            ["incliné vers l'avant", "is_tiltforward"],
            ["incliné vers l'arrière", "is_tiltback"],
            ["posé écran vers le haut", "is_faceup", "écran tourné vers le haut"],
            ["posé écran vers le bas", "is_facedown", "écran tourné vers le bas"],
          ]),
        },
        "lorsque CyberPi [tilt]",
      ),
      { type: "event_whenbroadcastreceived" },
      { type: "event_broadcast" },
    ],
  },
  {
    name: "Contrôle",
    id: "control",
    style: "control",
    blocks: [
      { type: "control_wait", inputs: { DURATION: number(1) } },
      { type: "control_if" },
      { type: "control_if_else" },
      { type: "control_if_repeat_new" },
      { type: "control_repeat_until" },
      { type: "control_forever" },
      { type: "control_repeat", inputs: { TIMES: number(10) } },
      { type: "control_wait_until" },
      { type: "control_stop" },
    ],
  },
  {
    name: "Opérateurs",
    id: "operators",
    style: "operators",
    blocks: [
      { type: "operator_random", inputs: { FROM: number(1), TO: number(10) } },
      { type: "operator_gt", inputs: { OPERAND1: number(""), OPERAND2: number(50) } },
      { type: "operator_lt", inputs: { OPERAND1: number(""), OPERAND2: number(50) } },
      { type: "operator_equals", inputs: { OPERAND1: text(""), OPERAND2: text("50") } },
      { type: "operator_and" },
      { type: "operator_or" },
      { type: "operator_not" },
    ],
  },
  {
    name: "Variables",
    id: "variables",
    style: "data",
    custom: "VARIABLE",
    blocks: [
      { type: "data_setvariableto", inputs: { VALUE: text("0") } },
      { type: "data_changevariableby", inputs: { VALUE: number(1) } },
      { type: "data_showvariable" },
      { type: "data_hidevariable" },
    ],
  },
  {
    name: "Moteurs",
    id: "mbot2",
    style: "mbot2",
    icon: "mbot2",
    blocks: [
      {
        type: "mbot2.mbot2_move_direction_with_time",
        shape: "stack",
        icon: "mbot2",
        label: "[DIRECTION] à [POWER] tr/min pendant [TIME] secondes",
        args: { DIRECTION: DIRECTIONS, POWER: number(50), TIME: number(1) },
      },
      {
        type: "mbot2.mbot2_move_direction_with_rpm",
        shape: "stack",
        icon: "mbot2",
        label: "[DIRECTION] à [POWER] tr/min",
        args: { DIRECTION: DIRECTIONS, POWER: number(50) },
      },
      {
        type: "mbot2.mbot2_move_straight_with_cm_and_inch",
        shape: "stack",
        icon: "mbot2",
        label: "[DIRECTION] de [POWER] [fieldMenu_3]",
        mblock: "[DIRECTION] [POWER] [fieldMenu_3] jusqu'à la fin",
        args: {
          DIRECTION: dropdown([["avancer", "forward"], ["reculer", "backward"]]),
          POWER: number(100),
          fieldMenu_3: dropdown([["cm", "cm"], ["pouces", "inch"]]),
        },
      },
      {
        type: "mbot2.mbot2_cw_and_ccw_with_angle",
        shape: "stack",
        icon: "mbot2",
        label: "tourner à [fieldMenu_1] de [ANGLE] °",
        mblock: "tourner à [fieldMenu_1] [ANGLE] ° jusqu'à la fin",
        // mBlock's own values: "cw" is the left turn.
        args: { fieldMenu_1: dropdown([["gauche", "cw"], ["droite", "ccw"]]), ANGLE: number(90) },
      },
      {
        type: "mbot2.mbot2_encoder_motor_stop",
        shape: "stack",
        icon: "mbot2",
        label: "arrêter [fieldMenu_1]",
        mblock: "arrêter le moteur encodeur [fieldMenu_1]",
        args: {
          fieldMenu_1: dropdown(
            [
              ["le moteur EM1", "EM1", "(1) EM1"],
              ["le moteur EM2", "EM2", "(2) EM2"],
              ["les deux moteurs", "ALL", "tout"],
            ],
            "ALL",
          ),
        },
      },
    ],
  },
  {
    name: "Capteur Ultrason 2",
    id: "ultrasonic",
    style: "mbuild",
    icon: "ultrasonic",
    blocks: [
      {
        type: "cyberpi_mbuild_ultrasonic2.mbuild_ultrasonic2_get_distance",
        shape: "reporter",
        icon: "ultrasonic",
        label: "capteur ultrason [index] : distance jusqu'à l'objet (cm)",
        args: { index: MODULE_INDEX },
      },
      {
        type: "cyberpi_mbuild_ultrasonic2.mbuild_ultrasonic2_out_of_range",
        shape: "boolean",
        icon: "ultrasonic",
        // Just « capteur ultrason », as on its first block: the 2 is the
        // sensor's model, not a number to read with the [index].
        label: "capteur ultrason [index] hors de portée ?",
        mblock: "capteur ultrason 2 [index] hors de portée ?",
        args: { index: MODULE_INDEX },
      },
      {
        type: "cyberpi_mbuild_ultrasonic2.mbuild_ultrasonic2_show_emotion",
        shape: "stack",
        icon: "ultrasonic",
        label: "capteur ultrason [index] affiche l'émotion [emotion]",
        mblock: "capteur ultrason 2 [index] affiche l'émotion [emotion]",
        args: {
          index: MODULE_INDEX,
          emotion: menu([
            ["somnolent", "sleepy", "en veille"],
            ["heureux", "happy"],
            ["étourdi", "dizzy"],
            ["clin d'œil", "wink", "lever les sourcils"],
            ["pensif", "thinking", "pense"],
          ]),
        },
      },
    ],
  },
  {
    name: "Capteur Quad RGB",
    id: "quadrgb",
    style: "mbuild",
    icon: "quadrgb",
    blocks: [
      {
        type: "mbuild_quad_color_sensor.mbuild_quad_color_sensor_is_line_and_background",
        shape: "boolean",
        icon: "quadrgb",
        label: "capteur quad RGB [index] sonde [inputMenu_2] détecte [inputMenu_3] ?",
        args: {
          index: MODULE_INDEX,
          inputMenu_2: menu([
            ["(1) R2", "R2"],
            ["(2) R1", "R1"],
            ["(3) L1", "L1"],
            ["(4) L2", "L2"],
            ["n'importe laquelle", "any", "aléatoire"],
          ]),
          inputMenu_3: menu([
            ["ligne", "line"],
            ["fond", "ground", "couleur de l'arrière-plan"],
            ...LINE_COLOURS,
          ]),
        },
      },
      {
        type: "mbuild_quad_color_sensor.mbuild_quad_color_sensor_get_off_track",
        shape: "reporter",
        icon: "quadrgb",
        label: "capteur quad RGB [index] écart avec la ligne (-100~100)",
        mblock: "capteur quad RGB [index] écart mesuré (-100~100)",
        args: { index: MODULE_INDEX },
      },
      {
        // mBlock's real name for « état de L1 et R1 ».
        type: "mbuild_quad_color_sensor.BLOCK_1618397596925",
        shape: "reporter",
        icon: "quadrgb",
        label: "capteur quad RGB [index] état de L1 et R1 en mode [inputMenu_1] (0~3)",
        args: {
          index: MODULE_INDEX,
          inputMenu_1: dropdown([
            ["ligne", "line"],
            ["fond", "ground", "arrière-plan"],
            ["blanc", "white"],
            ["rouge", "red"],
            ["jaune", "yellow"],
            ["vert", "green"],
            ["cyan", "cyan"],
            ["bleu", "blue"],
            ["violet", "purple"],
            ["noir", "black"],
            ["couleur personnalisée", "custom", "couleur auto-définie"],
          ]),
        },
      },
    ],
  },
];

export function isBlockSpec(block: BlockSpec | ScratchBlock): block is BlockSpec {
  return "label" in block;
}

/** The robot's blocks (not Scratch's own), by type. */
export const BLOCK_SPECS: ReadonlyMap<string, BlockSpec> = new Map(
  CATEGORIES.flatMap((category) => category.blocks)
    .filter(isBlockSpec)
    .map((block) => [block.type, block]),
);

/** The block type of the small menu block in slot `arg` of block `type`. */
export function menuType(type: string, arg: string): string {
  return `${type}_${arg}_menu`;
}

/** The name of the field of that menu block, mBlock's way. */
export function menuField(type: string, arg: string): string {
  return `${menuType(type, arg)}_option`;
}

/**
 * The block's label with its default values and menu choices, as the
 * palette shows it: « lire le son salut jusqu'à la fin ».
 */
export function defaultLabel(block: BlockSpec): string {
  return fillIn(block.label, block, ([label]) => label);
}

/**
 * The same in mBlock's words, as the mission hints quote it: « arrêter le
 * moteur encodeur tout » for « arrêter les deux moteurs ».
 */
export function mblockLabel(block: BlockSpec): string {
  return fillIn(block.mblock ?? block.label, block, ([label, , mblock]) => mblock ?? label);
}

function fillIn(label: string, block: BlockSpec, word: (option: Option) => string): string {
  return label.replace(/\[(\w+)\]/g, (_, name: string) => {
    const arg = block.args[name];
    switch (arg.kind) {
      case "dropdown":
      case "menu": {
        const option = arg.options.find(([, value]) => value === arg.value);
        return option ? word(option) : arg.value;
      }
      default:
        return String(arg.value);
    }
  });
}
