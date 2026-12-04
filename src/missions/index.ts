/**
 * Everything about writing good missions: the rules, the robot, the mBlock
 * blocks and the ready-made progression. Pure data and functions, used by
 * the admin and by the Netlify function that invents missions with AI.
 */
import { unknownBlocks } from "./blocks";
import { MISSION_LIBRARY, type MissionIdea } from "./library";
import type { MissionDraft } from "./types";

export * from "./banner";
export * from "./blocks";
export * from "./guide";
export * from "./library";
export * from "./types";

export function toDraft(mission: MissionDraft): MissionDraft {
  return {
    title: mission.title,
    story: mission.story,
    objective: mission.objective,
    constraints: [...mission.constraints],
    success_criteria: [...mission.success_criteria],
    difficulty: mission.difficulty,
    hint1: mission.hint1,
    hint2: mission.hint2,
  };
}

/** Blocks quoted in the constraints and hints that mBlock doesn't have. */
export function draftUnknownBlocks(mission: MissionDraft): string[] {
  const texts = [...mission.constraints, mission.hint1, mission.hint2];
  return [...new Set(texts.flatMap(unknownBlocks))];
}

/** Titles compared without case, accents or punctuation. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Ready-made missions already in the app, by slug (matched by title). */
export function usedIdeas(missions: { title: string }[]): Set<string> {
  const titles = new Set(missions.map((m) => normalizeTitle(m.title)));
  return new Set(
    MISSION_LIBRARY.filter((idea) =>
      titles.has(normalizeTitle(idea.title)),
    ).map((idea) => idea.slug),
  );
}

/** The first ready-made mission, in order, that isn't in the app yet. */
export function nextIdea(
  missions: { title: string }[],
): MissionIdea | undefined {
  const used = usedIdeas(missions);
  return MISSION_LIBRARY.find((idea) => !used.has(idea.slug));
}
