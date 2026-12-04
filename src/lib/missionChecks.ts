/**
 * The success criteria the nephew has ticked while testing a mission, kept
 * on the device like the hints he opened. A tick belongs to the words of a
 * criterion: if Tonton rewrites one, that one starts unticked again.
 */
type Store = Pick<Storage, "getItem" | "setItem">;

const key = (missionId: number) => `mission-checks-${missionId}`;

function readTicked(missionId: number, store: Store): string[] {
  try {
    const saved: unknown = JSON.parse(store.getItem(key(missionId)) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/** For each criterion, whether he has ticked it. */
export function getTicks(
  missionId: number,
  criteria: string[],
  store: Store = localStorage,
): boolean[] {
  const ticked = readTicked(missionId, store);
  return criteria.map((criterion) => ticked.includes(criterion));
}

export function saveTicks(
  missionId: number,
  criteria: string[],
  ticks: boolean[],
  store: Store = localStorage,
): void {
  try {
    store.setItem(
      key(missionId),
      JSON.stringify(criteria.filter((_, index) => ticks[index])),
    );
  } catch {
    // Storage full or blocked: the ticks only last until he leaves the page.
  }
}
