/**
 * The atelier inside the missions: each mission opens the atelier with its
 * own program (see src/editor/saved.ts).
 */

/** The atelier with a mission's own program. */
export function atelierPath(missionId: number): string {
  return `/atelier?mission=${missionId}`;
}

/** The mission an atelier address is for: `?mission=12`. */
export function missionFromSearch(search: URLSearchParams): number | null {
  const id = Number(search.get("mission"));
  return Number.isInteger(id) && id > 0 ? id : null;
}
