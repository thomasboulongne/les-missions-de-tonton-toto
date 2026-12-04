import type { Difficulty } from "../types";
import type { ChapterId, SkillId } from "./guide";

/** What the mission form is filled with. */
export interface MissionDraft {
  title: string;
  story: string;
  objective: string;
  constraints: string[];
  success_criteria: string[];
  difficulty: Difficulty;
  hint1: string;
  hint2: string;
}

/**
 * A mission to show Thomas before he uses it: a ready-made one, or one
 * the AI invented (which has no slug, and says why it fits now).
 */
export interface MissionProposal extends MissionDraft {
  chapter: ChapterId;
  skills: SkillId[];
  minutes: number;
  materials: string[];
  tonton_note: string;
  slug?: string;
  why?: string;
}

// ---------------------------------------------------------------------------
// The AI mission generator's API (netlify/functions/mission-ideas.ts)

/** What Thomas asks the AI for. Left out: the AI picks what fits. */
export interface GenerateRequest {
  difficulty?: Difficulty;
  chapter?: ChapterId;
  /** Thomas's ideas, in his words. */
  wish?: string;
  /** Titles proposed just before, that Thomas didn't keep. */
  avoid?: string[];
}

export interface GenerationResult {
  mission: MissionProposal;
  /** Things Thomas should double-check before using the mission. */
  warnings: string[];
  costUsd: number;
  model: string;
}

export type JobStatus = "queued" | "running" | "done" | "error";

export interface MissionJob {
  id: string;
  status: JobStatus;
  createdAt: string;
  result?: GenerationResult;
  error?: string;
}

export interface MissionAiStatus {
  available: boolean;
  /** Why it isn't: no API key, a budget of 0, or the month's budget spent. */
  reason?: "no-key" | "disabled" | "budget";
  model: string;
  /** True when Netlify bills the AI in credits (AI Gateway). */
  viaNetlify: boolean;
  creditsPerUsd: number;
  month: { usd: number; count: number; budgetUsd: number };
}
