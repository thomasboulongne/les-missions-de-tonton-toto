/**
 * Scratch's block library (scratch-blocks, the one mBlock is built on) set
 * up like mBlock for the mBot2: French labels, mBlock's colours, and the
 * robot's blocks from catalog.ts, all in the palette from the start.
 *
 * scratch-blocks bundles its own Blockly: everything Blockly comes from it,
 * never from the "blockly" package.
 */
import * as ScratchBlocks from "scratch-blocks";
import {
  CATEGORIES,
  STYLES,
  isBlockSpec,
  menuField,
  menuType,
  type Arg,
  type BlockSpec,
  type Category,
  type ScratchBlock,
  type Shape,
} from "./catalog";
import { iconUrl } from "./icons";
import { IF_REPEAT_MESSAGE, MBLOCK_MESSAGES, PLAIN_MESSAGES } from "./messages";

type Workspace = ScratchBlocks.WorkspaceSvg;
type ToolboxItem = ScratchBlocks.utils.toolbox.ToolboxItemInfo;
type FlyoutItem = ScratchBlocks.utils.toolbox.FlyoutItemInfo;
type BlockInfo = ScratchBlocks.utils.toolbox.BlockInfo;
type BlockState = ScratchBlocks.serialization.blocks.State;
/** scratch-blocks also reads a second colour and an icon on categories. */
type CategoryInfo = ScratchBlocks.utils.toolbox.CategoryInfo & {
  secondaryColour: string;
  iconURI?: string;
};

/** The variable a new program starts with, as in Scratch. */
const DEFAULT_VARIABLE = "ma variable";

/** mBlock's size for the blocks, the same in the palette as on the page. */
export const BLOCK_SCALE = 0.8;

/**
 * The palette is as wide as its widest block, within these bounds: at
 * least Scratch's width (less on a phone), at most 40% of the editor.
 */
const PALETTE_WIDTH = { min: 250, minShareOfEditor: 0.45, maxShareOfEditor: 0.4 };

const SHAPE_EXTENSIONS: Record<Shape, string> = {
  hat: "shape_hat",
  stack: "shape_statement",
  reporter: "output_number",
  boolean: "output_boolean",
};

/** Scratch's colours for its other categories, and its editor colours. */
const SCRATCH_COLOURS = {
  motion: ["#4C97FF", "#4280D7", "#3373CC"],
  looks: ["#9966FF", "#855CD6", "#774DCB"],
  sounds: ["#CF63CF", "#C94FC9", "#BD42BD"],
  sensing: ["#5CB1D6", "#47A8D1", "#2E8EB8"],
  pen: ["#0fBD8C", "#0DA57A", "#0B8E69"],
  data_lists: ["#FF661A", "#FF5500", "#E64D00"],
  more: ["#FF6680", "#FF4D6A", "#FF3355"],
} as const;

const EDITOR_COLOURS = {
  text: "#FFFFFF",
  workspace: "#F9F9F9",
  toolboxHover: "#4C97FF",
  toolboxSelected: "#E9EEF2",
  toolboxText: "#575E75",
  toolbox: "#FFFFFF",
  // A cooler grey than the page, so the open palette stands apart from it.
  flyout: "#E2E8F0",
  scrollbar: "#CECDCE",
  scrollbarHover: "#CECDCE",
  textField: "#FFFFFF",
  textFieldText: "#575E75",
  insertionMarker: "#000000",
  colourPickerStroke: "#FFFFFF",
  fieldShadow: "rgba(255, 255, 255, 0.3)",
  dropDownShadow: "rgba(0, 0, 0, .3)",
  numPadBackground: "#547AB2",
  numPadBorder: "#435F91",
  numPadActiveBackground: "#435F91",
  numPadText: "white",
  valueReportBackground: "#FFFFFF",
  valueReportBorder: "#AAAAAA",
  menuHover: "rgba(0, 0, 0, 0.2)",
};

function blockStyle([primary, secondary, tertiary]: readonly string[]) {
  return {
    colourPrimary: primary,
    colourSecondary: secondary,
    colourTertiary: tertiary,
    colourQuaternary: tertiary,
  };
}

export function createTheme(): ScratchBlocks.Theme {
  const styles: Record<string, unknown> = { ...EDITOR_COLOURS };
  for (const [name, colours] of Object.entries(SCRATCH_COLOURS)) {
    styles[name] = blockStyle(colours);
  }
  for (const [name, { primary, secondary, tertiary }] of Object.entries(STYLES)) {
    styles[name] = blockStyle([primary, secondary, tertiary]);
  }
  // Named like Scratch's own theme: scratch-blocks' styles for the palette's
  // titles and buttons only apply to a theme called "default".
  return new ScratchBlocks.Theme(
    "default",
    styles as Record<string, ScratchBlocks.Theme.BlockStyle>,
  );
}

/** Labels use [NAME] for arguments; Blockly wants %1, and %% for a %. */
function interpolate(label: string, toArg: (name: string) => object): [string, object[]] {
  const args: object[] = [];
  const message = label
    .replace(/%/g, "%%")
    .replace(/\[(\w+)\]/g, (_, name: string) => {
      args.push(toArg(name));
      return `%${args.length}`;
    });
  return [message, args];
}

function argJson(name: string, arg: Arg): object {
  switch (arg.kind) {
    case "dropdown":
      return { type: "field_dropdown", name, options: arg.options.map(([l, v]) => [l, v]) };
    case "colour":
      return { type: "input_value", name, check: "Colour" };
    default:
      return { type: "input_value", name };
  }
}

function defineBlock(block: BlockSpec, style: string) {
  const [message, args] = interpolate(block.label, (name) => argJson(name, block.args[name]));
  const json = {
    type: block.type,
    // The extension's picture and a line, as on mBlock's extension blocks.
    message0: "%1 %2",
    args0: [
      { type: "field_image", src: iconUrl(block.icon), width: 28, height: 26, alt: "" },
      { type: "field_vertical_separator" },
    ],
    message1: message,
    args1: args,
    inputsInline: true,
    style,
    extensions: ["scratch_extension", SHAPE_EXTENSIONS[block.shape]],
  };
  ScratchBlocks.Blocks[block.type] = {
    init(this: ScratchBlocks.Block) {
      this.jsonInit(json);
    },
  };

  // The small round menus in slots that also take a reporter.
  for (const [name, arg] of Object.entries(block.args)) {
    if (arg.kind !== "menu") continue;
    const menuJson = {
      message0: "%1",
      args0: [
        {
          type: "field_dropdown",
          name: menuField(block.type, name),
          options: arg.options.map(([l, v]) => [l, v]),
        },
      ],
      output: null,
      outputShape: ScratchBlocks.OUTPUT_SHAPE_ROUND,
      style,
    };
    ScratchBlocks.Blocks[menuType(block.type, name)] = {
      init(this: ScratchBlocks.Block) {
        this.jsonInit(menuJson);
      },
    };
  }
}

function defineIfRepeat() {
  ScratchBlocks.Blocks.control_if_repeat_new = {
    init(this: ScratchBlocks.Block) {
      const workspace = this.workspace.options.parentWorkspace ?? this.workspace;
      this.jsonInit({
        message0: IF_REPEAT_MESSAGE,
        message1: "%1",
        message2: "%1",
        lastDummyAlign2: "RIGHT",
        args0: [{ type: "input_value", name: "CONDITION", check: "Boolean" }],
        args1: [{ type: "input_statement", name: "SUBSTACK" }],
        args2: [
          {
            type: "field_image",
            src: workspace.options.pathToMedia + "repeat.svg",
            width: 24,
            height: 24,
            alt: "*",
            flip_rtl: true,
          },
        ],
        extensions: ["colours_control", "shape_statement"],
      });
    },
  };
}

/**
 * scratch-blocks' palette is always 250 px wide, at Scratch's block size:
 * mBlock's long blocks (« capteur quad RGB 1 sonde (1) R2 détecte ligne ? »)
 * end up cut off. Here it grows to show them whole, up to 40% of the
 * editor's width, at the same size as on the page.
 */
function sizePalette() {
  interface Palette {
    width_: number;
    targetWorkspace: Workspace | null;
    isVisible: () => boolean;
  }
  const palette = ScratchBlocks.CheckableContinuousFlyout.prototype as unknown as {
    getFlyoutScale: () => number;
    getWidth: (this: Palette) => number;
  };
  palette.getFlyoutScale = () => BLOCK_SCALE;
  palette.getWidth = function () {
    // Closed, it takes no room: the page starts at the categories.
    if (!this.isVisible()) return 0;
    const editorWidth = this.targetWorkspace?.getInjectionDiv().clientWidth || 1000;
    const min = Math.min(PALETTE_WIDTH.min, editorWidth * PALETTE_WIDTH.minShareOfEditor);
    const max = Math.max(min, editorWidth * PALETTE_WIDTH.maxShareOfEditor);
    return Math.round(Math.min(Math.max(this.width_, min), max));
  };
}

/**
 * Pinching moves the page with the fingers, as on a map: it grows as much
 * as the gap between them grows, and follows the point between them.
 * Blockly's own pinch grows faster than the fingers part, around whichever
 * finger moved last, and never follows them across the screen.
 */
function pinchLikeAMap() {
  interface Fingers {
    /** The point between them, in the SVG's coordinates. */
    x: number;
    y: number;
    gap: number;
  }
  interface Pinch {
    startWorkspace_: Workspace | null;
    cachedPoints: Map<string, ScratchBlocks.utils.Coordinate | null>;
    /** The fingers at the last move. */
    fingers?: Fingers;
    /** The gap between the fingers when they landed, and the zoom then. */
    landing?: { gap: number; scale: number };
  }
  const gesture = ScratchBlocks.Gesture.prototype as unknown as {
    handleTouchStart: (this: Pinch, event: PointerEvent) => void;
    handlePinch: (this: Pinch, event: PointerEvent) => void;
  };
  const measure = (pinch: Pinch): Fingers | undefined => {
    const workspace = pinch.startWorkspace_;
    if (!workspace || pinch.cachedPoints.size !== 2) return undefined;
    const [first, second] = pinch.cachedPoints.values();
    if (!first || !second) return undefined;
    // Blockly keeps the fingers in page coordinates.
    const point = workspace.getParentSvg().createSVGPoint();
    point.x = (first.x + second.x) / 2 - window.scrollX;
    point.y = (first.y + second.y) / 2 - window.scrollY;
    const { x, y } = point.matrixTransform(workspace.getInverseScreenCTM() ?? undefined);
    return { x, y, gap: ScratchBlocks.utils.Coordinate.distance(first, second) };
  };
  // From the moment the second finger lands, so none of the move is lost.
  const touchStart = gesture.handleTouchStart;
  gesture.handleTouchStart = function (event) {
    touchStart.call(this, event);
    this.fingers = measure(this);
    const workspace = this.startWorkspace_;
    this.landing =
      this.fingers && workspace ? { gap: this.fingers.gap, scale: workspace.scale } : undefined;
  };
  gesture.handlePinch = function (event) {
    event.preventDefault();
    const workspace = this.startWorkspace_;
    const before = this.fingers;
    const now = measure(this);
    this.fingers = now;
    const canvas = workspace?.getCanvas().getCTM();
    if (!workspace || !canvas || !before || !now || !this.landing?.gap) return;
    // The zoom follows the gap since the fingers landed, so it comes back
    // the same after it stopped at its smallest or largest.
    const { minScale, maxScale } = workspace.options.zoomOptions;
    const wanted = (this.landing.scale * now.gap) / this.landing.gap;
    const scale = Math.min(Math.max(wanted, minScale), maxScale);
    const growth = scale / workspace.scale;
    // What was between the fingers goes back between them. As in Blockly's
    // zoom, setScale then takes the palette's width off the scroll.
    workspace.scrollX = now.x - (before.x - canvas.e) * growth;
    workspace.scrollY = now.y - (before.y - canvas.f) * growth;
    workspace.setScale(scale);
  };
}

/**
 * Blockly keeps the view over the blocks plus half a screen around them, so
 * zooming in anywhere but the middle of a small program pulled the whole
 * page back. What is on screen now always stays in reach: a zoom or a pinch
 * leaves the point under the fingers (or the mouse) where it is. Dragging
 * still can't push the blocks further away, and recentring still centres on
 * them.
 */
function keepViewInReach(workspace: Workspace) {
  const metrics = workspace.getMetricsManager();
  const scrollArea = metrics.getScrollMetrics.bind(metrics);
  let centring = false;
  metrics.getScrollMetrics = (inWorkspaceUnits, viewMetrics, contentMetrics) => {
    const view = viewMetrics ?? metrics.getViewMetrics(false);
    const area = scrollArea(false, view, contentMetrics);
    let top = area.top;
    let left = area.left;
    let bottom = area.top + area.height;
    let right = area.left + area.width;
    if (!centring) {
      top = Math.min(top, view.top);
      left = Math.min(left, view.left);
      bottom = Math.max(bottom, view.top + view.height);
      right = Math.max(right, view.left + view.width);
    }
    const scale = inWorkspaceUnits ? workspace.scale : 1;
    return {
      top: top / scale,
      left: left / scale,
      width: (right - left) / scale,
      height: (bottom - top) / scale,
    };
  };
  const scrollCenter = workspace.scrollCenter.bind(workspace);
  workspace.scrollCenter = () => {
    centring = true;
    try {
      scrollCenter();
    } finally {
      centring = false;
    }
  };
}

/**
 * Every zoom step also laid the palette out again, though its blocks keep
 * their size whatever the zoom: that made each step of a pinch slower.
 */
function zoomWithoutPalette(workspace: Workspace) {
  const setScale = workspace.setScale.bind(workspace);
  workspace.setScale = (scale) => {
    const palette = workspace.getFlyout(false);
    if (!palette) return setScale(scale);
    const reflow = palette.reflow;
    palette.reflow = () => {};
    try {
      setScale(scale);
    } finally {
      palette.reflow = reflow;
    }
  };
}

type CategoryItem = ScratchBlocks.ISelectableToolboxItem;

/** Blockly's toolbox methods that the palette's opening and closing use. */
interface PaletteToolbox {
  getSelectedItem: () => CategoryItem | null;
  updateFlyout_: (oldItem: CategoryItem | null, newItem: CategoryItem | null) => void;
  deselectItem_: (item: CategoryItem) => void;
}

/**
 * Opens or closes the palette. The blocks stay where they are on the
 * screen: closing it shows the part of the page that was under it.
 */
function showPalette(workspace: Workspace, shown: boolean) {
  const palette = workspace.getFlyout(false);
  const canvas = workspace.getCanvas().getCTM();
  if (!palette || !canvas || palette.isVisible() === shown) return;
  palette.setVisible(shown);
  // Blockly counts the scroll from the palette's edge, which just moved.
  workspace.scrollX = canvas.e - workspace.getMetricsManager().getAbsoluteMetrics().left;
  workspace.resize();
  if (!shown) {
    // No category is on show any more.
    const toolbox = workspace.getToolbox() as unknown as PaletteToolbox | null;
    const category = toolbox?.getSelectedItem();
    if (toolbox && category) toolbox.deselectItem_(category);
  }
}

/**
 * A tap on the page closes the palette, to make room, and a category opens
 * it again, right at that category. Closed, the categories take blocks
 * dropped on them, as the open palette does.
 */
function closablePalette(workspace: Workspace) {
  const toolbox = workspace.getToolbox();
  const palette = workspace.getFlyout(false);
  if (
    !(toolbox instanceof ScratchBlocks.Toolbox) ||
    !(palette instanceof ScratchBlocks.CheckableContinuousFlyout)
  ) {
    return;
  }

  workspace.addChangeListener((event) => {
    if (
      event.type === ScratchBlocks.Events.CLICK &&
      (event as ScratchBlocks.Events.Click).targetType === "workspace"
    ) {
      showPalette(workspace, false);
    }
  });

  const categories = toolbox as unknown as PaletteToolbox;
  const scrollToCategory = categories.updateFlyout_.bind(toolbox);
  categories.updateFlyout_ = (oldItem, newItem) => {
    if (newItem && !palette.isVisible()) {
      showPalette(workspace, true);
      // Straight there, rather than scrolling past the other categories.
      const blocks = palette.getWorkspace();
      const top = palette.getCategoryScrollPosition(newItem.getName());
      const { scrollHeight, viewHeight } = blocks.getMetrics();
      if (top !== null) {
        blocks.scrollbar?.setY(Math.min(Math.ceil(top) * blocks.scale, scrollHeight - viewHeight));
      }
    }
    scrollToCategory(oldItem, newItem);
  };

  const paletteArea = toolbox.getClientRect.bind(toolbox);
  toolbox.getClientRect = () =>
    palette.isVisible()
      ? paletteArea()
      : ScratchBlocks.Toolbox.prototype.getClientRect.call(toolbox);
}

/** The trash's size, how far around it a finger still drops in it, and its gap to the edge. */
const TRASH = { size: 48, reach: 16, margin: 20 };

/**
 * The trash, at the bottom right of the page under the zoom buttons: a
 * block dragged onto it lifts its lid, and is deleted when dropped there.
 * The palette takes blocks back too, as in Scratch, but less visibly.
 */
class Trash extends ScratchBlocks.DeleteArea implements ScratchBlocks.IPositionable {
  override id = "trash";
  private readonly workspace: Workspace;
  private readonly group: SVGElement;
  private top = 0;
  private left = 0;

  constructor(workspace: Workspace) {
    super();
    this.workspace = workspace;
    const svg = ScratchBlocks.utils.dom.createSvgElement;
    const { size } = TRASH;
    this.group = svg(
      "g",
      { class: "atelierTrash", role: "img", "aria-label": "Corbeille" },
      workspace.getSvgGroup(),
    );
    svg("title", {}, this.group).textContent = "Glisse un bloc ici pour le supprimer";
    const button = svg("g", { class: "atelierTrashButton" }, this.group);
    svg("circle", { cx: size / 2, cy: size / 2, r: size / 2 - 1 }, button);
    // The header's trash, 24 wide, in the middle.
    const icon = svg("g", { transform: `translate(${size / 2 - 12}, ${size / 2 - 12})` }, button);
    svg("path", { class: "atelierTrashLid", d: "M3 6h18M8 6V4h8v2" }, icon);
    svg("path", { d: "M19 6l-1 14H6L5 6M10 11v5M14 11v5" }, icon);

    const { Capability } = ScratchBlocks.ComponentManager;
    workspace.getComponentManager().addComponent({
      component: this,
      // Placed before the zoom buttons (2): it takes the corner, they go above it.
      weight: 1,
      capabilities: [Capability.DELETE_AREA, Capability.DRAG_TARGET, Capability.POSITIONABLE],
    });
  }

  position(metrics: ScratchBlocks.MetricsManager.UiMetrics, placed: ScratchBlocks.utils.Rect[]) {
    const { uiPosition, utils } = ScratchBlocks;
    const { size, margin } = TRASH;
    const corner = uiPosition.getCornerOppositeToolbox(this.workspace, metrics);
    // In line with the zoom buttons, 36 wide and 20 from the edge.
    const fromEdge = margin + 18 - size / 2;
    const start = uiPosition.getStartPositionRect(
      corner,
      new utils.Size(size, size),
      fromEdge,
      margin,
      metrics,
      this.workspace,
    );
    const bump =
      corner.vertical === uiPosition.verticalPosition.TOP
        ? uiPosition.bumpDirection.DOWN
        : uiPosition.bumpDirection.UP;
    const { top, left } = uiPosition.bumpPositionRect(start, margin, bump, placed);
    this.top = top;
    this.left = left;
    this.group.setAttribute("transform", `translate(${left}, ${top})`);
  }

  getBoundingRectangle() {
    const { size } = TRASH;
    return new ScratchBlocks.utils.Rect(this.top, this.top + size, this.left, this.left + size);
  }

  /** Where a finger drops in the trash, on the screen. */
  override getClientRect() {
    const { size, reach } = TRASH;
    const page = this.workspace.getParentSvg().getBoundingClientRect();
    const top = page.top + this.top;
    const left = page.left + this.left;
    return new ScratchBlocks.utils.Rect(
      top - reach,
      top + size + reach,
      left - reach,
      left + size + reach,
    );
  }

  // Blockly asks wouldDelete() first, on every move.
  override onDragOver() {
    this.group.classList.toggle("atelierTrashOpen", this.wouldDelete_);
  }

  override onDragExit() {
    this.group.classList.remove("atelierTrashOpen");
  }

  override onDrop() {
    this.group.classList.remove("atelierTrashOpen");
  }
}

let defined = false;

/**
 * French, mBlock's words, the robot's blocks, and a pinch that follows the
 * fingers. Once per page.
 */
export function defineBlocks() {
  if (defined) return;
  defined = true;
  ScratchBlocks.ScratchMsgs.setLocale("fr");
  Object.assign(ScratchBlocks.Msg, MBLOCK_MESSAGES, PLAIN_MESSAGES);
  // No stage to show a reporter's value on: no checkbox next to them.
  ScratchBlocks.Extensions.unregister("monitor_block");
  ScratchBlocks.Extensions.register("monitor_block", () => {});
  sizePalette();
  pinchLikeAMap();
  for (const category of CATEGORIES) {
    for (const block of category.blocks) {
      if (isBlockSpec(block)) defineBlock(block, category.style);
    }
  }
  defineIfRepeat();
}

/** The default value in a round slot, as the small block that holds it. */
function shadow(type: string, name: string, arg: Arg): BlockState | null {
  switch (arg.kind) {
    case "number":
      return { type: "math_number", fields: { NUM: arg.value } };
    case "text":
      return { type: "text", fields: { TEXT: arg.value } };
    case "note":
      return { type: "note", fields: { NOTE: arg.value } };
    case "colour":
      return { type: "colour_picker", fields: { COLOUR: arg.value } };
    case "menu":
      return { type: menuType(type, name), fields: { [menuField(type, name)]: arg.value } };
    case "dropdown":
      return null;
  }
}

function paletteBlock(block: BlockSpec | ScratchBlock): BlockInfo {
  const args = isBlockSpec(block) ? block.args : (block.inputs ?? {});
  const inputs: Record<string, { shadow: BlockState }> = {};
  const fields: Record<string, string> = {};
  for (const [name, arg] of Object.entries(args)) {
    const value = shadow(block.type, name, arg);
    if (value) inputs[name] = { shadow: value };
    else if (arg.kind === "dropdown") fields[name] = arg.value;
  }
  if (block.type === "event_broadcast") {
    inputs.BROADCAST_INPUT = { shadow: { type: "event_broadcast_menu" } };
  }
  return { kind: "block", type: block.type, inputs, fields };
}

function toolboxCategory(category: Category): ToolboxItem {
  const { primary, secondary } = STYLES[category.style];
  const common = {
    kind: "category",
    name: category.name,
    id: category.id,
    colour: primary,
    secondaryColour: secondary,
    categorystyle: undefined,
    cssconfig: undefined,
    hidden: undefined,
    ...(category.icon ? { iconURI: iconUrl(category.icon, primary) } : {}),
  };
  const info: CategoryInfo = category.custom
    ? { ...common, custom: category.custom }
    : { ...common, contents: category.blocks.map(paletteBlock) };
  return info;
}

/** The palette: every category, one under the other as in mBlock. */
function createToolbox(): ScratchBlocks.utils.toolbox.ToolboxInfo {
  return { kind: "categoryToolbox", contents: CATEGORIES.map(toolboxCategory) };
}

/**
 * Draws the palette again: scratch-blocks only does it when asked. Blockly
 * redraws an open palette (it lets go of the old one as it closes it), so
 * a closed palette opens for it, and closes again after.
 */
function redrawToolbox(workspace: Workspace) {
  // No toolbox any more once the page has closed the editor.
  const toolbox = workspace.getToolbox() as { forceRerender?: () => void } | null;
  const closed = workspace.getFlyout(false)?.isVisible() === false;
  if (closed) showPalette(workspace, true);
  toolbox?.forceRerender?.();
  if (closed) showPalette(workspace, false);
}

/**
 * The Variables category, made when the palette is drawn: « Créer une
 * variable », one round block per variable, then the four blocks for the
 * first one. No lists: CyberPi missions don't use them.
 */
/**
 * The round variable block's field (scratch-blocks' "field_variable_getter")
 * is saved, and read back, as XML text: `<field name="VARIABLE" id="…">`.
 */
function variableGetterState(variable: ScratchBlocks.IVariableModel<ScratchBlocks.IVariableState>) {
  const field = ScratchBlocks.utils.xml.createElement("field");
  field.setAttribute("name", "VARIABLE");
  field.setAttribute("id", variable.getId());
  field.setAttribute("variabletype", variable.getType());
  field.textContent = variable.getName();
  return ScratchBlocks.utils.xml.domToText(field);
}

function variablesFlyout(workspace: Workspace): FlyoutItem[] {
  const category = CATEGORIES.find((c) => c.custom === "VARIABLE");
  const variables = workspace
    .getVariableMap()
    .getVariablesOfType("")
    .sort(ScratchBlocks.Variables.compareByName);
  const items: FlyoutItem[] = [
    { kind: "button", text: ScratchBlocks.Msg.NEW_VARIABLE, callbackkey: "CREATE_VARIABLE" },
  ];
  for (const variable of variables) {
    items.push({
      kind: "block",
      type: "data_variable",
      fields: { VARIABLE: variableGetterState(variable) },
    });
  }
  if (variables.length && category) {
    (items[items.length - 1] as BlockInfo).gap = 24;
    for (const block of category.blocks) {
      const info = paletteBlock(block);
      info.fields = { ...info.fields, VARIABLE: { id: variables[0].getId() } };
      items.push(info);
    }
  }
  return items;
}

/**
 * The editor's questions, in the page's own dialogs: Blockly would use the
 * browser's prompt() and alert(), which look out of place on a tablet.
 */
export interface Dialogs {
  /** Asks for a name: a new variable or message, or a variable's new name. */
  prompt: (message: string, defaultValue: string, callback: (text: string | null) => void) => void;
  /** Asks before something big, like deleting several blocks at once. */
  confirm: (message: string, callback: (ok: boolean) => void) => void;
  /** Tells why something didn't happen: a name already taken. */
  alert: (message: string, callback?: () => void) => void;
}

export interface EditorOptions {
  /** Where scratch-blocks' pictures are served, ending in "/". */
  media: string;
  dialogs: Dialogs;
  /** The program to open, as saveProgram() gave it. A new one otherwise. */
  program?: object | null;
}

/** Draws the editor in `container`, with the program to open on its page. */
export function createWorkspace(container: Element, options: EditorOptions): Workspace {
  defineBlocks();
  const { dialogs } = options;
  ScratchBlocks.dialog.setAlert(dialogs.alert);
  ScratchBlocks.dialog.setConfirm(dialogs.confirm);
  ScratchBlocks.dialog.setPrompt(dialogs.prompt);
  // An empty name is how scratch-blocks hears "cancel".
  ScratchBlocks.ScratchVariables.setPromptHandler((message, defaultValue, callback) =>
    dialogs.prompt(message, defaultValue, (text) => callback(text ?? "", [], {})),
  );

  const toolbox = createToolbox();
  const workspace = ScratchBlocks.inject(container, {
    // Only the first category for now: the palette is drawn in full below,
    // once the Variables category can be built.
    toolbox: { ...toolbox, contents: toolbox.contents.slice(0, 1) },
    theme: createTheme(),
    media: options.media,
    scratchTheme: ScratchBlocks.ScratchBlocksTheme.CLASSIC,
    zoom: { controls: true, wheel: true, pinch: true, startScale: BLOCK_SCALE },
    move: { scrollbars: true, drag: true, wheel: true },
    grid: { spacing: 24, length: 1, colour: "#D4D4D8" },
    comments: false,
    collapse: false,
    sounds: false,
    trashcan: false,
    modalInputs: false,
  });
  keepViewInReach(workspace);
  zoomWithoutPalette(workspace);
  closablePalette(workspace);
  new Trash(workspace);
  workspace.resize();

  workspace.registerToolboxCategoryCallback("VARIABLE", variablesFlyout);
  workspace.registerButtonCallback("CREATE_VARIABLE", (button) => {
    ScratchBlocks.ScratchVariables.createVariable(button.getTargetWorkspace(), undefined, "");
  });

  // The program and its variables, before the palette shows them. Without
  // events: opening it is nothing to undo.
  ScratchBlocks.Events.disable();
  try {
    if (options.program) {
      try {
        ScratchBlocks.serialization.workspaces.load(options.program, workspace);
      } catch (error) {
        console.warn("Saved program not loaded:", error);
        workspace.clear();
      }
    }
    startProgram(workspace);
  } finally {
    ScratchBlocks.Events.enable();
  }
  workspace.updateToolbox(toolbox);
  redrawToolbox(workspace);

  // After a new, renamed or deleted variable, so its blocks show up in the
  // palette. Once for a batch of them, as when « annuler » brings several
  // back.
  let redraw = 0;
  workspace.addChangeListener((event) => {
    if (
      event.type === ScratchBlocks.Events.VAR_CREATE ||
      event.type === ScratchBlocks.Events.VAR_RENAME ||
      event.type === ScratchBlocks.Events.VAR_DELETE
    ) {
      cancelAnimationFrame(redraw);
      redraw = requestAnimationFrame(() => redrawToolbox(workspace));
    }
  });

  return workspace;
}

/** A new program: the default variable, and an empty page. */
function startProgram(workspace: Workspace) {
  const variables = workspace.getVariableMap();
  if (!variables.getVariable(DEFAULT_VARIABLE, "")) {
    variables.createVariable(DEFAULT_VARIABLE, "");
  }
}

/**
 * Empties the page and removes the variables but the default one, in one
 * step that « annuler » brings back.
 */
export function clearProgram(workspace: Workspace) {
  ScratchBlocks.Events.setGroup(true);
  try {
    for (const block of workspace.getTopBlocks(false)) block.dispose(false);
    const variables = workspace.getVariableMap();
    for (const variable of variables.getAllVariables()) {
      if (variable.getName() !== DEFAULT_VARIABLE || variable.getType() !== "") {
        variables.deleteVariable(variable);
      }
    }
    startProgram(workspace);
  } finally {
    ScratchBlocks.Events.setGroup(false);
  }
}

export function saveProgram(workspace: Workspace): object {
  return ScratchBlocks.serialization.workspaces.save(workspace);
}

/** Redraws the editor at its container's size, after the page changed it. */
export function resizeWorkspace(workspace: Workspace) {
  ScratchBlocks.svgResize(workspace);
}

/** Whether a change goes in the program, rather than the view (scroll, a click). */
export function changesProgram(event: ScratchBlocks.Events.Abstract): boolean {
  return !event.isUiEvent;
}

export type { Workspace };
