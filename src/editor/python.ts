/**
 * The MicroPython that the CyberPi runs, written from the blocks the way
 * mBlock 5 writes it when it uploads a program: the same `cyberpi`, `mbot2`
 * and `mbuild` calls for each block (copied from mBlock's extensions,
 * December 2026). Each "lorsque…" block becomes an `@event` function.
 *
 * It reads the workspace as Blockly saves it (JSON), so it needs no browser:
 * the editor calls it on every change, and the tests call it directly.
 */
import { menuField, menuType } from "./catalog";

export interface SerializedBlock {
  type: string;
  id?: string;
  enabled?: boolean;
  fields?: Record<string, unknown>;
  inputs?: Record<string, SerializedInput>;
  next?: SerializedInput;
}

export interface SerializedInput {
  block?: SerializedBlock;
  shadow?: SerializedBlock;
}

export interface SerializedVariable {
  name: string;
  id: string;
  type?: string;
}

export interface SerializedWorkspace {
  blocks?: { blocks?: SerializedBlock[] };
  variables?: SerializedVariable[];
}

/** Blockly's type for the messages of « diffuser » and « lorsque je reçois ». */
const BROADCAST_TYPE = "broadcast_msg";

const INDENT = "    ";

const PYTHON_KEYWORDS = new Set(
  (
    "False None True and as assert async await break class continue def del " +
    "elif else except finally for from global if import in is lambda " +
    "nonlocal not or pass raise return try while with yield"
  ).split(" "),
);

/** Names the program uses itself: modules, and Python's builtins we call. */
const TAKEN_NAMES = new Set([
  "event",
  "time",
  "cyberpi",
  "mbot2",
  "mbuild",
  "random",
  "math",
  "int",
  "str",
  "range",
]);

interface Hat {
  decorator: string;
  name: string;
}

/** The module that the code for each block needs, beyond event, time and cyberpi. */
type Module = "mbot2" | "mbuild" | "random";

class Writer {
  private readonly modules = new Set<Module>();
  private readonly variableNames = new Map<string, string>();
  private readonly messageNames = new Map<string, string>();
  private readonly functionCount = new Map<string, number>();

  constructor(variables: SerializedVariable[]) {
    const used = new Set<string>();
    for (const variable of variables) {
      if (variable.type === BROADCAST_TYPE) {
        this.messageNames.set(variable.id, variable.name);
      } else if (!variable.type) {
        const name = uniqueName(pythonName(variable.name), used);
        used.add(name);
        this.variableNames.set(variable.id, name);
      }
    }
  }

  get globals(): string[] {
    return [...this.variableNames.values()];
  }

  get imports(): string[] {
    return ["event", "time", "cyberpi", ...[...this.modules].sort()];
  }

  use(module: Module) {
    this.modules.add(module);
  }

  /** The function's name, numbered from the second one on. */
  functionName(base: string): string {
    const count = (this.functionCount.get(base) ?? 0) + 1;
    this.functionCount.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  }

  variable(block: SerializedBlock, field: string): string {
    const { id, name } = variableReference(block.fields?.[field]);
    return (id && this.variableNames.get(id)) ?? pythonName(name ?? "variable");
  }

  message(block: SerializedBlock, field: string): string {
    const { id, name } = variableReference(block.fields?.[field]);
    return (id && this.messageNames.get(id)) ?? name ?? "message";
  }

  /** The Python of one script: a "lorsque…" block and what is under it. */
  script(hat: SerializedBlock): string[] | null {
    const header = this.hat(hat);
    if (!header) return null;
    const body = this.statements(hat.next?.block);
    const globals = this.globals;
    return [
      header.decorator,
      `def ${header.name}():`,
      ...indent([
        ...(globals.length ? [`global ${globals.join(", ")}`] : []),
        ...(body.length || globals.length ? body : ["pass"]),
      ]),
    ];
  }

  private hat(block: SerializedBlock): Hat | null {
    const field = (name: string) => String(block.fields?.[name] ?? "");
    switch (block.type) {
      case "cyberpi.cyberpi_when_launch":
        return { decorator: "@event.start", name: this.functionName("on_start") };
      case "cyberpi.cyberpi_when_button_press":
        return {
          decorator: `@event.is_press(${pyString(field("fieldMenu_2") || "a")})`,
          name: this.functionName("is_btn_press"),
        };
      case "cyberpi.cyberpi_when_direction_key_press":
        return {
          decorator: `@event.is_press(${pyString(field("fieldMenu_2") || "up")})`,
          name: this.functionName("is_joy_press"),
        };
      case "cyberpi.cyberpi_when_detect_attitude": {
        const tilt = identifier(field("tilt")) || "is_tiltleft";
        return { decorator: `@event.${tilt}`, name: this.functionName(`on_${tilt}`) };
      }
      case "event_whenbroadcastreceived":
        return {
          decorator: `@event.receive(${pyString(this.message(block, "BROADCAST_OPTION"))})`,
          name: this.functionName("on_receive"),
        };
      default:
        return null;
    }
  }

  /** A stack of blocks, one after the other. */
  statements(first: SerializedBlock | undefined): string[] {
    const lines: string[] = [];
    for (let block = first; block; block = block.next?.block) {
      if (block.enabled === false) continue;
      lines.push(...this.statement(block));
    }
    return lines;
  }

  /** The inside of a C-shaped block: never empty in Python. */
  private body(block: SerializedBlock, input: string): string[] {
    const lines = this.statements(block.inputs?.[input]?.block);
    return indent(lines.length ? lines : ["pass"]);
  }

  private statement(block: SerializedBlock): string[] {
    const field = (name: string) => String(block.fields?.[name] ?? "");
    const value = (input: string) => this.value(block, input);
    const number = (input: string) => numeric(this.value(block, input, "0"));
    const condition = (input: string) => this.value(block, input, "False");

    switch (block.type) {
      // Audio
      case "cyberpi.cyberpi_play_audio_until_3":
        return [`cyberpi.audio.play_until(${this.menu(block, "file_name", "hi")})`];
      case "cyberpi.cyberpi_play_music_with_tone_and_note_2":
        return [`cyberpi.audio.play_music(${note(number("number_1"))}, ${number("number_2")})`];
      case "cyberpi.cyberpi_play_buzzer_tone_with_time":
        return [`cyberpi.audio.play_tone(int(${number("number_1")}), ${number("number_2")})`];
      case "cyberpi.cyberpi_set_volume":
        return [`cyberpi.audio.set_vol(${number("number_1")})`];

      // LED
      case "cyberpi.cyberpi_play_led_animation_until":
        return [`cyberpi.led.play(${pyString(field("LED_animation") || "rainbow")})`];
      case "cyberpi.cyberpi_led_show_single_with_color_and_time_2": {
        const led = this.menu(block, "fieldMenu_1", "all");
        const seconds = number("number_3");
        return [
          `cyberpi.led.on(${this.rgb(block, "color_1")}, ${led})`,
          `time.sleep(${isNegative(seconds) ? "0" : seconds})`,
          `cyberpi.led.on(0, 0, 0, ${led})`,
        ];
      }
      case "cyberpi.cyberpi_led_show_single_with_color_2":
        return [
          `cyberpi.led.on(${this.rgb(block, "color_1")}, ${this.menu(block, "fieldMenu_1", "all")})`,
        ];
      case "cyberpi.cyberpi_led_off_2":
        return [`cyberpi.led.off(${this.menu(block, "fieldMenu_1", "all")})`];

      // Affichage
      case "cyberpi.cyberpi_display_println":
        return [`cyberpi.console.println(${value("string_2") ?? '""'})`];
      case "cyberpi.cyberpi_display_print":
        return [`cyberpi.console.print(${value("string_2") ?? '""'})`];
      case "cyberpi.cyberpi_display_clear":
        return ["cyberpi.console.clear()"];

      // Capteurs
      case "cyberpi.cyberpi_timer_reset":
        return ["cyberpi.timer.reset()"];

      // Évènements
      case "event_broadcast":
        return [`cyberpi.broadcast(${this.broadcast(block)})`];

      // Contrôle
      case "control_wait":
        return [`time.sleep(${number("DURATION")})`];
      case "control_repeat": {
        const times = number("TIMES");
        const count = /^\d+$/.test(times) ? times : `int(${times})`;
        return [`for _ in range(${count}):`, ...this.body(block, "SUBSTACK")];
      }
      case "control_forever":
        return ["while True:", ...this.body(block, "SUBSTACK")];
      case "control_if":
        return [`if ${condition("CONDITION")}:`, ...this.body(block, "SUBSTACK")];
      case "control_if_else":
        return [
          `if ${condition("CONDITION")}:`,
          ...this.body(block, "SUBSTACK"),
          "else:",
          ...this.body(block, "SUBSTACK2"),
        ];
      case "control_wait_until":
        return [`while not ${condition("CONDITION")}:`, `${INDENT}pass`];
      case "control_repeat_until":
        return [`while not ${condition("CONDITION")}:`, ...this.body(block, "SUBSTACK")];
      case "control_if_repeat_new":
        return [`while ${condition("CONDITION")}:`, ...this.body(block, "SUBSTACK")];
      case "control_stop":
        switch (field("STOP_OPTION")) {
          case "this script":
            return ["cyberpi.stop_this()"];
          case "other scripts in sprite":
            return ["cyberpi.stop_other()"];
          default:
            return ["cyberpi.stop_all()"];
        }

      // Variables: CyberPi has no stage to show them on.
      case "data_setvariableto":
        return [`${this.variable(block, "VARIABLE")} = ${value("VALUE") ?? "0"}`];
      case "data_changevariableby": {
        const name = this.variable(block, "VARIABLE");
        return [`${name} = ${name} + ${number("VALUE")}`];
      }
      case "data_showvariable":
      case "data_hidevariable":
        return [];

      // mBot2
      case "mbot2.mbot2_move_direction_with_time":
        this.use("mbot2");
        return [
          `mbot2.${identifier(field("DIRECTION")) || "forward"}(${number("POWER")}, ${number("TIME")})`,
        ];
      case "mbot2.mbot2_move_direction_with_rpm":
        this.use("mbot2");
        return [`mbot2.${identifier(field("DIRECTION")) || "forward"}(${number("POWER")})`];
      case "mbot2.mbot2_move_straight_with_cm_and_inch": {
        this.use("mbot2");
        const distance = number("POWER");
        const signed = field("DIRECTION") === "backward" ? negate(distance) : distance;
        return [
          field("fieldMenu_3") === "inch"
            ? `mbot2.straight(${field("DIRECTION") === "backward" ? `(${signed})` : signed} * 2.54)`
            : `mbot2.straight(${signed})`,
        ];
      }
      case "mbot2.mbot2_cw_and_ccw_with_angle": {
        this.use("mbot2");
        const angle = number("ANGLE");
        // mBlock's "cw" is « gauche », which mbot2.turn() takes as negative.
        return [`mbot2.turn(${field("fieldMenu_1") === "ccw" ? angle : negate(angle)})`];
      }
      case "mbot2.mbot2_encoder_motor_stop":
        this.use("mbot2");
        return [`mbot2.EM_stop(${pyString(field("fieldMenu_1") || "ALL")})`];

      // Capteur ultrason 2
      case "cyberpi_mbuild_ultrasonic2.mbuild_ultrasonic2_show_emotion":
        this.use("mbuild");
        return [
          `mbuild.ultrasonic2.play(${this.menu(block, "emotion", "sleepy")}, ${this.menu(block, "index", "1")})`,
        ];

      default: {
        // A reporter left on its own does nothing; an unknown block says so.
        const expression = this.expression(block);
        return expression === null ? [`# bloc inconnu : ${block.type}`] : [];
      }
    }
  }

  /** A reporter or condition block, as a Python expression. */
  private expression(block: SerializedBlock): string | null {
    const field = (name: string) => String(block.fields?.[name] ?? "");
    const number = (input: string) => numeric(this.value(block, input, "0"));
    const condition = (input: string) => this.value(block, input, "False");
    const index = () => this.menu(block, "index", "1");

    switch (block.type) {
      // Values typed in the slots
      case "math_number":
        return pyNumber(field("NUM"));
      case "text":
        return pyLiteral(field("TEXT"));
      case "note":
        return pyNumber(field("NOTE"));
      case "colour_picker":
        return pyString(field("COLOUR"));
      case "data_variable":
        return this.variable(block, "VARIABLE");

      // Détection de mouvement, Capteurs
      case "cyberpi.cyberpi_detect_attitude":
        return `cyberpi.is_${identifier(field("tilt")) || "tiltforward"}()`;
      case "cyberpi.cyberpi_shaked_value":
        return "cyberpi.get_shakeval()";
      case "cyberpi.cyberpi_button_press":
      case "cyberpi.cyberpi_direction_key_press":
        return `cyberpi.controller.is_press(${pyString(field("fieldMenu_1"))})`;
      case "cyberpi.cyberpi_loudness":
        return 'cyberpi.get_loudness("maximum")';
      case "cyberpi.cyberpi_brightness":
        return "cyberpi.get_bri()";
      case "cyberpi.cyberpi_timer_get":
        return "cyberpi.timer.get()";

      // Opérateurs
      case "operator_random": {
        this.use("random");
        const from = number("FROM");
        const to = number("TO");
        const whole = (code: string) => /^-?\d+$/.test(code);
        return `random.${whole(from) && whole(to) ? "randint" : "uniform"}(${from}, ${to})`;
      }
      case "operator_gt":
        return `(${number("OPERAND1")} > ${number("OPERAND2")})`;
      case "operator_lt":
        return `(${number("OPERAND1")} < ${number("OPERAND2")})`;
      case "operator_equals":
        return `(${number("OPERAND1")} == ${number("OPERAND2")})`;
      case "operator_and":
        return `(${condition("OPERAND1")} and ${condition("OPERAND2")})`;
      case "operator_or":
        return `(${condition("OPERAND1")} or ${condition("OPERAND2")})`;
      case "operator_not":
        return `(not ${condition("OPERAND")})`;

      // Capteur ultrason 2
      case "cyberpi_mbuild_ultrasonic2.mbuild_ultrasonic2_get_distance":
        this.use("mbuild");
        return `mbuild.ultrasonic2.get(${index()})`;
      case "cyberpi_mbuild_ultrasonic2.mbuild_ultrasonic2_out_of_range":
        this.use("mbuild");
        return `(mbuild.ultrasonic2.get(${index()}) >= 300)`;

      // Capteur quad RGB
      case "mbuild_quad_color_sensor.mbuild_quad_color_sensor_is_line_and_background": {
        this.use("mbuild");
        const probe = this.menu(block, "inputMenu_2", "R2");
        const target = this.menuValue(block, "inputMenu_3") ?? "line";
        if (target === "line") return `mbuild.quad_rgb_sensor.is_line(${probe}, ${index()})`;
        if (target === "ground") {
          return `mbuild.quad_rgb_sensor.is_background(${probe}, ${index()})`;
        }
        const colour = this.menu(block, "inputMenu_3", "line");
        return `mbuild.quad_rgb_sensor.is_color(${colour}, ${probe}, ${index()})`;
      }
      case "mbuild_quad_color_sensor.mbuild_quad_color_sensor_get_off_track":
        this.use("mbuild");
        return `mbuild.quad_rgb_sensor.get_offset_track(${index()})`;
      case "mbuild_quad_color_sensor.BLOCK_1618397596925":
        this.use("mbuild");
        return `mbuild.quad_rgb_sensor.get_${identifier(field("inputMenu_1")) || "line"}_sta("middle", ${index()})`;

      default:
        return null;
    }
  }

  /**
   * What is in a round or hexagonal slot: the block dropped in it, else
   * the value typed in it, else `empty`.
   */
  private value(block: SerializedBlock, input: string): string | null;
  private value(block: SerializedBlock, input: string, empty: string): string;
  private value(block: SerializedBlock, input: string, empty?: string): string | null {
    const slot = block.inputs?.[input];
    const inner = slot?.block ?? slot?.shadow;
    if (!inner || inner.enabled === false) return empty ?? null;
    if (inner.type === menuType(block.type, input)) {
      const choice = inner.fields?.[menuField(block.type, input)];
      return choice === undefined ? (empty ?? null) : pyLiteral(String(choice));
    }
    return this.expression(inner) ?? empty ?? null;
  }

  /** The choice of a menu slot, when nothing was dropped on it. */
  private menuValue(block: SerializedBlock, input: string): string | null {
    const slot = block.inputs?.[input];
    const inner = slot?.block ?? slot?.shadow;
    if (inner?.type !== menuType(block.type, input)) return null;
    const choice = inner.fields?.[menuField(block.type, input)];
    return choice === undefined ? null : String(choice);
  }

  /** A menu slot's choice, as a Python value: "all", 1, "R2". */
  private menu(block: SerializedBlock, input: string, fallback: string): string {
    return this.value(block, input) ?? pyLiteral(fallback);
  }

  /** « diffuser »: the message picked in its menu, or the block dropped on it. */
  private broadcast(block: SerializedBlock): string {
    const slot = block.inputs?.BROADCAST_INPUT;
    const inner = slot?.block ?? slot?.shadow;
    if (!inner || inner.type === "event_broadcast_menu") {
      return pyString(inner ? this.message(inner, "BROADCAST_OPTION") : "message");
    }
    return this.expression(inner) ?? pyString("message");
  }

  /** A colour slot as `r, g, b`, the way cyberpi.led.on() takes it. */
  private rgb(block: SerializedBlock, input: string): string {
    const slot = block.inputs?.[input];
    const picker = [slot?.block, slot?.shadow].find((b) => b?.type === "colour_picker");
    const hex = String(picker?.fields?.COLOUR ?? "#000000");
    const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!match) return "0, 0, 0";
    return match
      .slice(1)
      .map((pair) => parseInt(pair, 16))
      .join(", ");
  }
}

const XML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (entity, code: string) => {
    if (code[0] !== "#") return XML_ENTITIES[code] ?? entity;
    const point = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return String.fromCodePoint(point);
  });
}

/**
 * Which variable a field names. Blockly saves it as `{ id }`, or as its
 * id alone; the round variable block as XML text, `<field id="…">nom</field>`.
 */
function variableReference(value: unknown): { id?: string; name?: string } {
  if (typeof value === "string") {
    if (!value.trimStart().startsWith("<")) return { id: value };
    const id = /\sid="([^"]*)"/.exec(value)?.[1];
    const name = />([^<]*)<\//.exec(value)?.[1];
    return {
      id: id === undefined ? undefined : decodeXml(id),
      name: name === undefined ? undefined : decodeXml(name),
    };
  }
  if (value && typeof value === "object") {
    const { id, name } = value as { id?: unknown; name?: unknown };
    return {
      id: typeof id === "string" ? id : undefined,
      name: typeof name === "string" ? name : undefined,
    };
  }
  return {};
}

/** An empty slot counts as 0 in Scratch, where Python would fail on "" < 50. */
function numeric(code: string): string {
  return code === '""' ? "0" : code;
}

function indent(lines: string[]): string[] {
  return lines.map((line) => (line ? INDENT + line : line));
}

/** A number typed in a slot. Scratch reads an empty or odd slot as 0. */
export function pyNumber(text: string): string {
  const trimmed = text.trim();
  const value = Number(trimmed);
  if (trimmed === "" || !Number.isFinite(value)) return "0";
  return String(value);
}

export function pyString(text: string): string {
  return JSON.stringify(text);
}

/**
 * Text typed in a slot: a number when it is one, as Scratch reads
 * « (distance) < (50) », else a string.
 */
export function pyLiteral(text: string): string {
  const trimmed = text.trim();
  if (trimmed !== "" && Number.isFinite(Number(trimmed))) return String(Number(trimmed));
  return pyString(text);
}

/** A menu choice used as part of a name: letters, digits and _ only. */
function identifier(text: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(text) ? text : "";
}

/** mBlock caps notes to what the speaker plays: 0 to 132. */
function note(code: string): string {
  if (!/^-?\d+(\.\d+)?$/.test(code)) return code;
  return String(Math.min(132, Math.max(0, Number(code))));
}

function isNegative(code: string): boolean {
  return /^-\d/.test(code);
}

function negate(code: string): string {
  if (/^-?\d+(\.\d+)?$/.test(code)) return pyNumber(String(-Number(code)));
  return `-(${code})`;
}

/**
 * A variable's name as Python accepts it: MicroPython only takes ASCII
 * letters, digits and _, so « ma vitesse » becomes ma_vitesse.
 */
export function pythonName(name: string): string {
  let safe = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!safe) safe = "variable";
  if (/^\d/.test(safe)) safe = `v_${safe}`;
  if (PYTHON_KEYWORDS.has(safe) || TAKEN_NAMES.has(safe)) safe = `${safe}_`;
  return safe;
}

function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) return name;
  let n = 2;
  while (used.has(`${name}_${n}`)) n++;
  return `${name}_${n}`;
}

/** The whole program for the CyberPi. */
export function generatePython(workspace: SerializedWorkspace): string {
  const writer = new Writer(workspace.variables ?? []);
  const topBlocks = (workspace.blocks?.blocks ?? []).filter((b) => b.enabled !== false);
  const scripts = topBlocks
    .map((block) => writer.script(block))
    .filter((lines): lines is string[] => lines !== null);

  if (!topBlocks.some((block) => block.type === "cyberpi.cyberpi_when_launch")) {
    // Without an @event.start function the CyberPi doesn't start the
    // program properly, so there is always one.
    const start = writer.script({ type: "cyberpi.cyberpi_when_launch" });
    if (start) scripts.unshift(["# Le départ du programme, même sans bloc « lorsque CyberPi démarre »", ...start]);
  }

  const lines = [
    "# Programme écrit par l'atelier de Tonton Toto",
    `import ${writer.imports.join(", ")}`,
    "",
  ];
  const globals = writer.globals;
  if (globals.length) {
    lines.push("# variables", ...globals.map((name) => `${name} = 0`), "");
  }
  for (const script of scripts) lines.push(...script, "");
  return lines.join("\n").trimEnd() + "\n";
}
