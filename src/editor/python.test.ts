import { describe, expect, it } from "vitest";
import { CATEGORIES, isBlockSpec, menuField, menuType, type Arg } from "./catalog";
import {
  generatePython,
  pyLiteral,
  pyNumber,
  pythonName,
  type SerializedBlock,
  type SerializedInput,
  type SerializedVariable,
} from "./python";

// Programs as Blockly saves them (serialization.workspaces.save), written
// with a few helpers.

const VAR_ID = "v1";
const MESSAGE_ID = "m1";

function program(blocks: SerializedBlock[], variables: SerializedVariable[] = []) {
  return generatePython({ blocks: { blocks }, variables });
}

/** Blocks one under the other; returns the first. */
function stack(...blocks: SerializedBlock[]): SerializedBlock {
  for (let i = 0; i < blocks.length - 1; i++) blocks[i].next = { block: blocks[i + 1] };
  return blocks[0];
}

const start = (...body: SerializedBlock[]): SerializedBlock =>
  stack({ type: "cyberpi.cyberpi_when_launch" }, ...body);

const num = (value: number | string): SerializedInput => ({
  shadow: { type: "math_number", fields: { NUM: value } },
});
const text = (value: string): SerializedInput => ({
  shadow: { type: "text", fields: { TEXT: value } },
});
/** A round menu slot of an mBlock block, set to `value`. */
const menu = (type: string, arg: string, value: string): SerializedInput => ({
  shadow: { type: menuType(type, arg), fields: { [menuField(type, arg)]: value } },
});
/** A block dropped on a slot, over its default value. */
const dropped = (block: SerializedBlock, under?: SerializedInput): SerializedInput => ({
  block,
  shadow: under?.shadow,
});

const variable = (name: string, id = VAR_ID): SerializedVariable => ({ name, id });
/** The round variable block: its field is saved as XML text. */
const getter = (name: string, id = VAR_ID): SerializedBlock => ({
  type: "data_variable",
  fields: { VARIABLE: `<field name="VARIABLE" id="${id}" variabletype="">${name}</field>` },
});

/** The lines of the program's functions, without the header. */
function body(code: string): string[] {
  return code.split("\n").filter((line) => line.startsWith("    "));
}

describe("generatePython", () => {
  it("writes an empty program that still starts", () => {
    expect(program([])).toBe(
      [
        "# Programme écrit par l'atelier de Tonton Toto",
        "import event, time, cyberpi",
        "",
        "# Le départ du programme, même sans bloc « lorsque CyberPi démarre »",
        "@event.start",
        "def on_start():",
        "    pass",
        "",
      ].join("\n"),
    );
  });

  it("writes « lorsque CyberPi démarre » and the mBot2 blocks under it", () => {
    const move = "mbot2.mbot2_move_direction_with_time";
    expect(
      program([
        start(
          {
            type: move,
            fields: { DIRECTION: "forward" },
            inputs: { POWER: num(50), TIME: num(1) },
          },
          {
            type: "mbot2.mbot2_cw_and_ccw_with_angle",
            fields: { fieldMenu_1: "cw" },
            inputs: { ANGLE: num(90) },
          },
          { type: "mbot2.mbot2_encoder_motor_stop", fields: { fieldMenu_1: "ALL" } },
        ),
      ]),
    ).toBe(
      [
        "# Programme écrit par l'atelier de Tonton Toto",
        "import event, time, cyberpi, mbot2",
        "",
        "@event.start",
        "def on_start():",
        "    mbot2.forward(50, 1)",
        "    mbot2.turn(-90)",
        '    mbot2.EM_stop("ALL")',
        "",
      ].join("\n"),
    );
  });

  it("turns left with a negative angle, as mbot2.turn() expects", () => {
    const turn = (direction: string, angle: SerializedInput) =>
      body(
        program([
          start({
            type: "mbot2.mbot2_cw_and_ccw_with_angle",
            fields: { fieldMenu_1: direction },
            inputs: { ANGLE: angle },
          }),
        ]),
      );
    expect(turn("cw", num(90))).toEqual(["    mbot2.turn(-90)"]);
    expect(turn("ccw", num(90))).toEqual(["    mbot2.turn(90)"]);
    expect(turn("cw", num(-45))).toEqual(["    mbot2.turn(45)"]);
    expect(turn("cw", dropped(getter("angle"), num(90)))).toEqual(["    mbot2.turn(-(angle))"]);
  });

  it("moves straight in cm or in inches, backwards as a negative distance", () => {
    const straight = (direction: string, unit: string) =>
      body(
        program([
          start({
            type: "mbot2.mbot2_move_straight_with_cm_and_inch",
            fields: { DIRECTION: direction, fieldMenu_3: unit },
            inputs: { POWER: num(10) },
          }),
        ]),
      );
    expect(straight("forward", "cm")).toEqual(["    mbot2.straight(10)"]);
    expect(straight("backward", "cm")).toEqual(["    mbot2.straight(-10)"]);
    expect(straight("forward", "inch")).toEqual(["    mbot2.straight(10 * 2.54)"]);
    expect(straight("backward", "inch")).toEqual(["    mbot2.straight((-10) * 2.54)"]);
  });

  it("lights the LEDs for a while, then turns them off", () => {
    const led = "cyberpi.cyberpi_led_show_single_with_color_and_time_2";
    expect(
      body(
        program([
          start({
            type: led,
            inputs: {
              fieldMenu_1: menu(led, "fieldMenu_1", "all"),
              color_1: { shadow: { type: "colour_picker", fields: { COLOUR: "#d0021b" } } },
              number_3: num(1),
            },
          }),
        ]),
      ),
    ).toEqual([
      '    cyberpi.led.on(208, 2, 27, "all")',
      "    time.sleep(1)",
      '    cyberpi.led.on(0, 0, 0, "all")',
    ]);
  });

  it("reads the menus in round slots: numbers as numbers, words as text", () => {
    const off = "cyberpi.cyberpi_led_off_2";
    const sound = "cyberpi.cyberpi_play_audio_until_3";
    expect(
      body(
        program([
          start(
            { type: off, inputs: { fieldMenu_1: menu(off, "fieldMenu_1", "3") } },
            { type: sound, inputs: { file_name: menu(sound, "file_name", "laugh") } },
          ),
        ]),
      ),
    ).toEqual(["    cyberpi.led.off(3)", '    cyberpi.audio.play_until("laugh")']);
  });

  it("declares the variables, starts them at 0, and makes them global in each function", () => {
    const code = program(
      [
        start(
          { type: "data_setvariableto", fields: { VARIABLE: { id: VAR_ID } }, inputs: { VALUE: text("10") } },
          { type: "data_changevariableby", fields: { VARIABLE: { id: VAR_ID } }, inputs: { VALUE: num(1) } },
          { type: "cyberpi.cyberpi_display_println", inputs: { string_2: dropped(getter("ma vitesse"), text("makeblock")) } },
          { type: "data_showvariable", fields: { VARIABLE: { id: VAR_ID } } },
        ),
        stack({ type: "cyberpi.cyberpi_when_button_press", fields: { fieldMenu_2: "b" } }),
      ],
      [variable("ma vitesse"), { name: "message", id: MESSAGE_ID, type: "broadcast_msg" }],
    );
    expect(code).toContain("# variables\nma_vitesse = 0\n");
    expect(code).toContain(
      [
        "@event.start",
        "def on_start():",
        "    global ma_vitesse",
        "    ma_vitesse = 10",
        "    ma_vitesse = ma_vitesse + 1",
        "    cyberpi.console.println(ma_vitesse)",
        "",
        '@event.is_press("b")',
        "def is_btn_press():",
        "    global ma_vitesse",
      ].join("\n"),
    );
    // Messages are not variables.
    expect(code).not.toMatch(/^message = /m);
  });

  it("keeps text in a variable as text", () => {
    expect(
      body(
        program(
          [
            start({
              type: "data_setvariableto",
              fields: { VARIABLE: { id: VAR_ID } },
              inputs: { VALUE: text("bonjour") },
            }),
          ],
          [variable("x")],
        ),
      ),
    ).toEqual(["    global x", '    x = "bonjour"']);
  });

  it("writes the loops and conditions", () => {
    const pressed: SerializedBlock = {
      type: "cyberpi.cyberpi_button_press",
      fields: { fieldMenu_1: "a" },
    };
    const code = program([
      start(
        {
          type: "control_repeat",
          inputs: {
            TIMES: num(3),
            SUBSTACK: { block: { type: "cyberpi.cyberpi_display_clear" } },
          },
        },
        {
          type: "control_if_else",
          inputs: {
            CONDITION: {
              block: { type: "operator_gt", inputs: { OPERAND1: num(""), OPERAND2: num(50) } },
            },
            SUBSTACK: { block: { type: "control_wait", inputs: { DURATION: num(0.5) } } },
          },
        },
        { type: "control_wait_until", inputs: { CONDITION: { block: pressed } } },
        {
          type: "control_if_repeat_new",
          inputs: { CONDITION: { block: { type: "operator_not", inputs: { OPERAND: { block: pressed } } } } },
        },
        { type: "control_forever" },
      ),
    ]);
    expect(body(code)).toEqual([
      "    for _ in range(3):",
      "        cyberpi.console.clear()",
      "    if (0 > 50):",
      "        time.sleep(0.5)",
      "    else:",
      "        pass",
      '    while not cyberpi.controller.is_press("a"):',
      "        pass",
      '    while (not cyberpi.controller.is_press("a")):',
      "        pass",
      "    while True:",
      "        pass",
    ]);
  });

  it("repeats a number of times given by a reporter", () => {
    expect(
      body(
        program([
          start({
            type: "control_repeat",
            inputs: { TIMES: dropped({ type: "cyberpi.cyberpi_timer_get" }, num(10)) },
          }),
        ]),
      )[0],
    ).toBe("    for _ in range(int(cyberpi.timer.get())):");
  });

  it("sends and receives messages by their name", () => {
    const code = program(
      [
        stack({ type: "event_whenbroadcastreceived", fields: { BROADCAST_OPTION: { id: MESSAGE_ID } } }),
        start({
          type: "event_broadcast",
          inputs: {
            BROADCAST_INPUT: {
              shadow: {
                type: "event_broadcast_menu",
                fields: { BROADCAST_OPTION: { id: MESSAGE_ID, name: "départ", type: "broadcast_msg" } },
              },
            },
          },
        }),
      ],
      [{ name: "départ", id: MESSAGE_ID, type: "broadcast_msg" }],
    );
    expect(code).toContain('@event.receive("départ")\ndef on_receive():\n    pass');
    expect(code).toContain('    cyberpi.broadcast("départ")');
  });

  it("numbers the functions of scripts that start the same way", () => {
    const code = program([start(), start()]);
    expect(code).toContain("def on_start():");
    expect(code).toContain("def on_start_2():");
    expect(code).not.toContain("# Le départ du programme");
  });

  it("reads the sensors under the robot and in front of it", () => {
    const quad = "mbuild_quad_color_sensor.mbuild_quad_color_sensor_is_line_and_background";
    const sees = (target: string) => ({
      type: quad,
      inputs: {
        index: menu(quad, "index", "1"),
        inputMenu_2: menu(quad, "inputMenu_2", "L1"),
        inputMenu_3: menu(quad, "inputMenu_3", target),
      },
    });
    const distance = "cyberpi_mbuild_ultrasonic2.mbuild_ultrasonic2_get_distance";
    const code = program([
      start(
        { type: "control_if", inputs: { CONDITION: { block: sees("line") } } },
        { type: "control_if", inputs: { CONDITION: { block: sees("ground") } } },
        { type: "control_if", inputs: { CONDITION: { block: sees("red") } } },
        {
          type: "control_if",
          inputs: {
            CONDITION: {
              block: {
                type: "operator_lt",
                inputs: {
                  OPERAND1: dropped({ type: distance, inputs: { index: menu(distance, "index", "2") } }, num("")),
                  OPERAND2: num(20),
                },
              },
            },
          },
        },
      ),
    ]);
    expect(code).toContain("import event, time, cyberpi, mbuild\n");
    expect(body(code).filter((line) => line.startsWith("    if"))).toEqual([
      '    if mbuild.quad_rgb_sensor.is_line("L1", 1):',
      '    if mbuild.quad_rgb_sensor.is_background("L1", 1):',
      '    if mbuild.quad_rgb_sensor.is_color("red", "L1", 1):',
      "    if (mbuild.ultrasonic2.get(2) < 20):",
    ]);
  });

  it("picks whole random numbers between whole bounds, and decimals otherwise", () => {
    const random = (from: number, to: number) => ({
      type: "cyberpi.cyberpi_display_println",
      inputs: { string_2: { block: { type: "operator_random", inputs: { FROM: num(from), TO: num(to) } } } },
    });
    const code = program([start(random(1, 10), random(0, 0.5))]);
    expect(code).toContain("import event, time, cyberpi, random\n");
    expect(body(code)).toEqual([
      "    cyberpi.console.println(random.randint(1, 10))",
      "    cyberpi.console.println(random.uniform(0, 0.5))",
    ]);
  });

  it("leaves out disabled blocks and blocks outside a script", () => {
    const code = program([
      start(
        { type: "cyberpi.cyberpi_display_clear", enabled: false },
        { type: "cyberpi.cyberpi_timer_reset" },
      ),
      { type: "cyberpi.cyberpi_display_clear" },
      { ...start(), enabled: false },
    ]);
    expect(body(code)).toEqual(["    cyberpi.timer.reset()"]);
    expect(code.match(/def /g)).toHaveLength(1);
  });

  it("says so when a block has no Python", () => {
    expect(body(program([start({ type: "looks_say" })]))).toEqual(["    # bloc inconnu : looks_say"]);
  });

  it("keeps notes to what the speaker plays", () => {
    const note = (value: number) => ({
      type: "cyberpi.cyberpi_play_music_with_tone_and_note_2",
      inputs: {
        number_1: { shadow: { type: "note", fields: { NOTE: value } } },
        number_2: num(0.25),
      },
    });
    expect(body(program([start(note(60), note(140))]))).toEqual([
      "    cyberpi.audio.play_music(60, 0.25)",
      "    cyberpi.audio.play_music(132, 0.25)",
    ]);
  });

  it("stops what the menu says", () => {
    const stop = (option: string) => ({ type: "control_stop", fields: { STOP_OPTION: option } });
    expect(body(program([start(stop("all"), stop("this script"), stop("other scripts in sprite"))]))).toEqual([
      "    cyberpi.stop_all()",
      "    cyberpi.stop_this()",
      "    cyberpi.stop_other()",
    ]);
  });
});

describe("every block of the palette", () => {
  /** The block as it comes out of the palette, with its default values. */
  function paletteBlock(type: string, args: Readonly<Record<string, Arg>>): SerializedBlock {
    const fields: Record<string, unknown> = {};
    const inputs: Record<string, SerializedInput> = {};
    for (const [name, arg] of Object.entries(args)) {
      switch (arg.kind) {
        case "number":
          inputs[name] = num(arg.value);
          break;
        case "text":
          inputs[name] = text(arg.value);
          break;
        case "note":
          inputs[name] = { shadow: { type: "note", fields: { NOTE: arg.value } } };
          break;
        case "colour":
          inputs[name] = { shadow: { type: "colour_picker", fields: { COLOUR: arg.value } } };
          break;
        case "menu":
          inputs[name] = menu(type, name, arg.value);
          break;
        case "dropdown":
          fields[name] = arg.value;
          break;
      }
    }
    return { type, fields, inputs };
  }

  const blocks = CATEGORIES.flatMap((category) => category.blocks).map((block) =>
    paletteBlock(block.type, isBlockSpec(block) ? block.args : (block.inputs ?? {})),
  );
  const isHat = (block: SerializedBlock) =>
    /when|whenbroadcastreceived/.test(block.type) && !block.type.endsWith("_until");
  const reporters = new Set(
    CATEGORIES.flatMap((category) => category.blocks)
      .filter((block) => isBlockSpec(block) && (block.shape === "reporter" || block.shape === "boolean"))
      .map((block) => block.type)
      .concat(["operator_random", "operator_gt", "operator_lt", "operator_equals", "operator_and", "operator_or", "operator_not"]),
  );

  it.each(blocks.map((block) => [block.type, block] as const))("%s has its Python", (_, block) => {
    let code: string;
    if (isHat(block)) {
      code = program([block]);
      expect(code).toMatch(/^@event\./m);
    } else if (reporters.has(block.type)) {
      code = program([
        start({ type: "cyberpi.cyberpi_display_println", inputs: { string_2: { block } } }),
      ]);
      expect(body(code)[0]).not.toBe('    cyberpi.console.println("")');
    } else {
      code = program([start(block)], [variable("ma variable")]);
    }
    expect(code).not.toContain("bloc inconnu");
  });
});

describe("pythonName", () => {
  it.each([
    ["ma variable", "ma_variable"],
    ["énergie", "energie"],
    ["vitesse max !", "vitesse_max"],
    ["1er tour", "v_1er_tour"],
    ["for", "for_"],
    ["cyberpi", "cyberpi_"],
    ["", "variable"],
    ["???", "variable"],
  ])("« %s » is %s in Python", (name, python) => {
    expect(pythonName(name)).toBe(python);
  });

  it("gives two variables that read the same two names", () => {
    const code = program([], [variable("a b", "1"), variable("a_b", "2")]);
    expect(code).toContain("a_b = 0\na_b_2 = 0\n");
  });
});

describe("values typed in slots", () => {
  it("reads numbers as Scratch does: an empty or odd slot is 0", () => {
    expect(pyNumber("12")).toBe("12");
    expect(pyNumber(" 0.50 ")).toBe("0.5");
    expect(pyNumber("")).toBe("0");
    expect(pyNumber("abc")).toBe("0");
  });

  it("keeps text as text, and numbers typed as text as numbers", () => {
    expect(pyLiteral("50")).toBe("50");
    expect(pyLiteral("bonjour")).toBe('"bonjour"');
    expect(pyLiteral('il a dit "oui"')).toBe('"il a dit \\"oui\\""');
    expect(pyLiteral("")).toBe('""');
  });
});
