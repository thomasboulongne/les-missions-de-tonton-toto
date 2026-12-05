/**
 * A program drawn read-only, with the atelier's blocks and look: for
 * Thomas's review and the nephew's carnet. No palette, and nothing moves
 * but the view.
 */
import * as ScratchBlocks from "scratch-blocks";
import { BLOCK_SCALE, createTheme, defineBlocks, type Workspace } from "./blockly";

/** Served by the scratchBlocksMedia plugin in vite.config.ts. */
const MEDIA = "/blocks-media/";

/** Smaller than this, the words on the blocks can't be read. */
const SMALLEST_READABLE = 0.5;

/** Room around the blocks, in pixels. */
const MARGIN = 16;

export interface ViewerOptions {
  /**
   * The full screen view: dragging, pinching and the zoom buttons. Without
   * it, a picture of the program that the page around it can cover.
   */
  interactive: boolean;
}

/**
 * Draws `program` (as the atelier saves it) in `container`. Throws, leaving
 * nothing behind, when the program can't be read.
 */
export function createViewer(
  container: Element,
  program: object,
  { interactive }: ViewerOptions,
): Workspace {
  defineBlocks();
  const workspace = ScratchBlocks.inject(container, {
    readOnly: true,
    theme: createTheme(),
    media: MEDIA,
    scratchTheme: ScratchBlocks.ScratchBlocksTheme.CLASSIC,
    zoom: {
      controls: interactive,
      wheel: interactive,
      pinch: interactive,
      startScale: BLOCK_SCALE,
      maxScale: interactive ? 3 : BLOCK_SCALE,
      minScale: 0.25,
    },
    // Blockly only places the view of a workspace that can scroll: the
    // picture has scrollbars too, hidden by its page.
    move: { scrollbars: true, drag: true, wheel: interactive },
    grid: { spacing: 24, length: 1, colour: "#D4D4D8" },
    comments: false,
    collapse: false,
    sounds: false,
    trashcan: false,
    modalInputs: false,
  });
  ScratchBlocks.Events.disable();
  try {
    ScratchBlocks.serialization.workspaces.load(program, workspace);
  } catch (error) {
    workspace.dispose();
    throw error;
  } finally {
    ScratchBlocks.Events.enable();
  }
  frameBlocks(workspace);
  return workspace;
}

/**
 * The whole program in view, at most as big as in the atelier. One too big
 * to fit at a readable size shows its top left, where its scripts start.
 */
export function frameBlocks(workspace: Workspace) {
  const blocks = workspace.getBlocksBoundingBox();
  const width = blocks.right - blocks.left;
  const height = blocks.bottom - blocks.top;
  if (width <= 0 || height <= 0) return;
  const view = workspace.getMetrics();
  const fit = Math.min(
    (view.viewWidth - 2 * MARGIN) / width,
    (view.viewHeight - 2 * MARGIN) / height,
  );
  const scale = Math.max(Math.min(fit, BLOCK_SCALE), SMALLEST_READABLE);
  workspace.setScale(scale);
  if (fit >= scale) {
    workspace.scrollCenter();
  } else {
    workspace.scroll(MARGIN - blocks.left * scale, MARGIN - blocks.top * scale);
  }
}

/** Redraws the view at its container's new size. */
export function resizeViewer(workspace: Workspace) {
  ScratchBlocks.svgResize(workspace);
}
