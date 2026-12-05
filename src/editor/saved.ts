/**
 * The programs the atelier keeps on the device: one per mission, so a
 * mission he comes back to (after « À retravailler ») opens where he left
 * it, and one for the atelier opened on its own, a sandbox.
 *
 * Plain data, no block library: the mission screen and the submission form
 * read them without loading the editor.
 */
import type { Program } from "../types";
import type { SerializedBlock, SerializedInput } from "./python";

type Store = Pick<Storage, "getItem" | "setItem">;

/** The sandbox's program, under the name it had before missions had theirs. */
const SANDBOX_KEY = "atelier-programme";

/** Where the program of a mission (or of the sandbox, without one) is kept. */
export function programKey(missionId?: number | null): string {
  return missionId ? `atelier-programme-mission-${missionId}` : SANDBOX_KEY;
}

/** Whether a value has the shape of a saved program. */
export function isProgram(value: unknown): value is Program {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const { blocks, variables } = value as { blocks?: unknown; variables?: unknown };
  if (blocks !== undefined) {
    if (typeof blocks !== "object" || blocks === null || Array.isArray(blocks)) return false;
    const list = (blocks as { blocks?: unknown }).blocks;
    if (list !== undefined && !Array.isArray(list)) return false;
  }
  return variables === undefined || Array.isArray(variables);
}

/** The program kept for a mission (or the sandbox's), if any. */
export function readProgram(
  missionId?: number | null,
  store: Pick<Storage, "getItem"> = localStorage,
): Program | null {
  try {
    const saved = store.getItem(programKey(missionId));
    const program: unknown = saved ? JSON.parse(saved) : null;
    return isProgram(program) ? program : null;
  } catch {
    return null;
  }
}

export function writeProgram(
  missionId: number | null | undefined,
  program: object,
  store: Store = localStorage,
): void {
  try {
    store.setItem(programKey(missionId), JSON.stringify(program));
  } catch {
    // Private browsing or a full storage: the program stays on screen.
  }
}

/**
 * How many blocks he placed: every block on the page and in the slots,
 * not the small ones that only hold a slot's value (Blockly's shadows).
 */
export function blockCount(program: Program | null | undefined): number {
  const count = (block: SerializedBlock | undefined): number => {
    if (!block) return 0;
    let total = 1 + count(block.next?.block);
    for (const input of Object.values(block.inputs ?? {}) as SerializedInput[]) {
      total += count(input.block);
    }
    return total;
  };
  return (program?.blocks?.blocks ?? []).reduce((total, block) => total + count(block), 0);
}

/** "1 bloc", "12 blocs". */
export function blocksText(count: number): string {
  return `${count} bloc${count > 1 ? "s" : ""}`;
}
