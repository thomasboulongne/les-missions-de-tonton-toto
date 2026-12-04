/**
 * Invents a new mission with Claude, following the same writing rules,
 * robot facts and mBlock blocks as the ready-made missions (src/missions).
 *
 * Credentials: on Netlify's credit-based plans, the AI Gateway sets
 * ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL for every function and bills the
 * calls in Netlify credits. A key set by Thomas in the Netlify settings
 * wins, and is billed by Anthropic instead.
 *
 * Settings (all optional):
 * - MISSION_AI_MODEL: the Claude model (default claude-opus-5-5).
 * - MISSION_AI_EFFORT: low, medium, high, xhigh or max (default medium).
 * - MISSION_AI_MONTHLY_BUDGET_USD: spending cap per calendar month, in US
 *   dollars. 0 turns the AI off. Default: 0.5 through Netlify's gateway
 *   (90 credits: the credits also pay for the deploys, and running out of
 *   them pauses every site of the team), 1 with Thomas's own key.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import {
  CHAPTERS,
  DIFFICULTY_RULES,
  MISSION_LIBRARY,
  PITFALLS,
  ROBOT_FACTS,
  SKILLS,
  SKILL_IDS,
  WRITING_RULES,
  blockReference,
  chapterById,
  draftUnknownBlocks,
  type ChapterId,
  type GenerateRequest,
  type GenerationResult,
  type MissionProposal,
  type SkillId,
} from "../../src/missions";
import type { Difficulty } from "../../src/types";

export const DEFAULT_MODEL = "claude-opus-5-5";
const DEFAULT_EFFORT = "medium";
const DEFAULT_MONTHLY_BUDGET_USD = { netlify: 0.5, ownKey: 1 };
const MAX_TOKENS = 8000;

/** What Netlify charges per US dollar of AI usage through its gateway. */
export const NETLIFY_CREDITS_PER_USD = 180;

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

export interface AiSettings {
  model: string;
  effort: Effort;
  monthlyBudgetUsd: number;
}

export function aiSettings(env = process.env): AiSettings {
  const effort = env.MISSION_AI_EFFORT?.trim().toLowerCase();
  const budget = Number.parseFloat(env.MISSION_AI_MONTHLY_BUDGET_USD ?? "");
  return {
    model: env.MISSION_AI_MODEL?.trim() || DEFAULT_MODEL,
    effort: EFFORTS.find((e) => e === effort) ?? DEFAULT_EFFORT,
    monthlyBudgetUsd:
      Number.isFinite(budget) && budget >= 0
        ? budget
        : aiAccess(env)?.viaNetlify
          ? DEFAULT_MONTHLY_BUDGET_USD.netlify
          : DEFAULT_MONTHLY_BUDGET_USD.ownKey,
  };
}

export interface AiAccess {
  apiKey: string;
  baseURL?: string;
  /** True when Netlify's AI Gateway bills the calls in credits. */
  viaNetlify: boolean;
}

/** How to reach Claude, or null when no key is available. */
export function aiAccess(env = process.env): AiAccess | null {
  const gatewayKey = env.NETLIFY_AI_GATEWAY_KEY;
  const gatewayUrl = env.NETLIFY_AI_GATEWAY_URL;
  if (env.ANTHROPIC_API_KEY) {
    const baseURL = env.ANTHROPIC_BASE_URL || undefined;
    return {
      apiKey: env.ANTHROPIC_API_KEY,
      baseURL,
      viaNetlify:
        (!!gatewayKey && env.ANTHROPIC_API_KEY === gatewayKey) ||
        (!!baseURL && (baseURL === gatewayUrl || /netlify/i.test(baseURL))),
    };
  }
  if (gatewayKey && gatewayUrl) {
    return { apiKey: gatewayKey, baseURL: gatewayUrl, viaNetlify: true };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Cost

interface Price {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

/** US dollars per million tokens (5-minute cache writes). */
const PRICES: Record<string, Price> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheWrite: 0.125,
    cacheRead: 0.01,
  },
  "claude-fable-5-2": { input: 8, output: 40, cacheWrite: 10, cacheRead: 0.2 },
};
/** For a model not in the table: the most expensive one, to stay safe. */
const FALLBACK_PRICE: Price = {
  input: 10,
  output: 50,
  cacheWrite: 12.5,
  cacheRead: 0.25,
};

export interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

export function usageCostUsd(model: string, usage: Usage): number {
  const price = PRICES[model] ?? FALLBACK_PRICE;
  return (
    (usage.input_tokens * price.input +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
      usage.output_tokens * price.output) /
    1_000_000
  );
}

// ---------------------------------------------------------------------------
// What the AI knows about the nephew

export type PastMissionStatus =
  | "draft"
  | "not-started"
  | "submitted"
  | "needs-work"
  | "done";

/** A mission already in the app, in the order the nephew gets them. */
export interface PastMission {
  title: string;
  difficulty: Difficulty;
  status: PastMissionStatus;
  /** What the nephew said was hard, in his last submission. */
  hard?: string | null;
  /** How many of the mission's 2 hints he had opened then (null: unknown). */
  hints?: number | null;
}

// ---------------------------------------------------------------------------
// The answer's shape

const CHAPTER_IDS = CHAPTERS.map((chapter) => chapter.id) as [
  ChapterId,
  ...ChapterId[],
];

export const GeneratedMissionSchema = z.object({
  title: z.string().describe("Titre court et joyeux, 2 à 6 mots."),
  chapter: z
    .enum(CHAPTER_IDS)
    .describe("Le chapitre de la progression où la mission se place."),
  difficulty: z.enum(["easy", "tricky", "expert"]),
  skills: z
    .array(z.enum(SKILL_IDS as [SkillId, ...SkillId[]]))
    .describe("Les notions travaillées. La première est la nouvelle notion."),
  minutes: z
    .number()
    .describe("Durée en minutes pour le neveu, installation comprise : 20 à 45."),
  materials: z
    .array(z.string())
    .describe("Ce qu'il faut préparer à la maison. Liste vide si rien."),
  story: z.string(),
  objective: z.string(),
  constraints: z.array(z.string()).describe("1 à 3 contraintes."),
  success_criteria: z.array(z.string()).describe("2 à 4 critères."),
  hint1: z.string(),
  hint2: z.string(),
  tonton_note: z
    .string()
    .describe(
      "Pour Tonton seulement, en le tutoyant : l'installation, le piège classique, une idée bonus.",
    ),
  why: z
    .string()
    .describe(
      "Pour Tonton : en une ou deux phrases, pourquoi cette mission maintenant.",
    ),
});

export type GeneratedMission = z.infer<typeof GeneratedMissionSchema>;

// ---------------------------------------------------------------------------
// Prompts

const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  easy: "facile",
  tricky: "costaud",
  expert: "expert",
};

const STATUS_NAMES: Record<PastMissionStatus, string> = {
  draft: "brouillon, pas encore donnée",
  "not-started": "pas encore commencée",
  submitted: "envoyée, pas encore relue par Tonton",
  "needs-work": "à retravailler : Tonton lui a demandé de réessayer",
  done: "réussie",
};

const EXAMPLE_SLUGS = [
  "le-carre-en-plus-court",
  "stop-avant-le-mur",
  "le-compteur-d-applaudissements",
];

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

function bullets(lines: string[]): string {
  return lines.map((line) => `- ${line}`).join("\n");
}

/** Everything that doesn't change between calls (cached by the API). */
export function systemPrompt(): string {
  const rules = WRITING_RULES.map(
    (section) => `## ${section.title}\n${bullets(section.rules)}`,
  ).join("\n\n");

  const progression = CHAPTERS.map((chapter) => {
    const missions = MISSION_LIBRARY.filter((m) => m.chapter === chapter.id)
      .map(
        (m) =>
          `  - ${m.title} (${DIFFICULTY_NAMES[m.difficulty]} ; ${m.skills
            .map((s) => SKILLS[s])
            .join(", ")})`,
      )
      .join("\n");
    return `${chapter.number}. ${chapter.title} [${chapter.id}] : ${chapter.goal}\n${missions}`;
  }).join("\n");

  const examples = EXAMPLE_SLUGS.map((slug) =>
    JSON.stringify(
      MISSION_LIBRARY.find((idea) => idea.slug === slug),
      (key, value) => (key === "slug" ? undefined : value),
      2,
    ),
  ).join("\n\n");

  return `You invent programming missions for an 8-year-old French boy who is learning to program his mBot2 robot with mBlock 5 (block coding, with the interface in French). His uncle, Tonton Toto (Thomas), gives him one mission at a time through a family web app. The boy reads the mission on his own, builds the program, films the robot and sends the video. Thomas then approves it or asks him to try again. A mission that is too hard, unclear or impossible with his robot makes him give up, so every mission must be doable, clear and fun.

Write everything in French. The mission itself is read by an 8-year-old on his own: short sentences, simple words, "tu". The tonton_note and why fields are for Thomas, an adult: address him as "tu", like the rest of the app ("Laisse-le mesurer", "demande-lui…").

# Writing rules
${rules}

# Difficulty
${bullets(Object.values(DIFFICULTY_RULES))}

# The robot
${bullets(ROBOT_FACTS)}

# Traps that make a mission impossible or frustrating
${bullets(PITFALLS)}

# mBlock blocks
In the constraints and hints, every block you name between « » must be one of these, spelled exactly as here. Only change the values in parentheses, and pick menu entries from the choices listed. Never put anything else between « » in the constraints and hints: text the boy has to type goes between straight quotes, like "Bonjour !".

${blockReference()}

# The ready-made progression
Thomas's library already has these missions, chapter by chapter. Yours must be different from all of them, but it can sit at the same level and reuse what they teach.

${progression}

# Examples of complete missions
${examples}

# Before you answer
Check that:
- the robot can really do it, on the floor, with things found at home, in 20 to 45 minutes;
- there is only one new notion compared with what the boy has already done;
- every block between « » is in the list above, spelled the same way;
- the story never contradicts the objective;
- each success criterion can be seen in a short video;
- hint 1 doesn't give the answer, and hint 2 doesn't give the whole program.`;
}

function describePastMissions(missions: PastMission[]): string {
  if (missions.length === 0) {
    return "Aucune pour l'instant : ce sera sa toute première mission.";
  }
  return missions
    .map((mission, index) => {
      let line = `${index + 1}. "${mission.title}" (${
        DIFFICULTY_NAMES[mission.difficulty]
      }) : ${STATUS_NAMES[mission.status]}.`;
      if (typeof mission.hints === "number") {
        line +=
          mission.hints === 0
            ? " Sans ouvrir d'indice."
            : ` Il avait ouvert ${mission.hints} indice${mission.hints > 1 ? "s" : ""} sur 2.`;
      }
      const hard = mission.hard?.trim();
      if (hard) line += `\n   Ce qui a été difficile pour lui : "${hard}"`;
      return line;
    })
    .join("\n");
}

/** Thomas's request, with what the nephew has done so far. */
export function userPrompt(
  request: GenerateRequest,
  missions: PastMission[],
  now = new Date(),
): string {
  const chapter = request.chapter ? chapterById(request.chapter) : undefined;
  const lines = [
    `- Difficulty: ${
      request.difficulty
        ? DIFFICULTY_NAMES[request.difficulty]
        : "choose what fits where he is now"
    }.`,
    `- Chapter: ${
      chapter
        ? `${chapter.number}. ${chapter.title} [${chapter.id}]`
        : "choose the next sensible step"
    }.`,
    `- Thomas's wishes: ${request.wish?.trim() ? `"${request.wish.trim()}"` : "none"}.`,
  ];
  if (request.avoid?.length) {
    lines.push(
      `- Thomas didn't keep these proposals, so suggest something else: ${request.avoid
        .map((title) => `"${title}"`)
        .join(", ")}.`,
    );
  }

  return `# The boy's missions so far, in the order he gets them
${describePastMissions(missions)}

# Thomas's request
${lines.join("\n")}
- Current month: ${MONTHS[now.getMonth()]} (a seasonal theme is welcome, never required).

Invent his next mission: a new one that builds on what he has succeeded, consolidates what he found hard (a mission to redo, both hints opened, what he wrote), and follows Thomas's wishes.`;
}

// ---------------------------------------------------------------------------
// Calling Claude

/** An error to show Thomas as is, with what the call cost anyway. */
export class AiError extends Error {
  costUsd: number;

  constructor(message: string, costUsd = 0) {
    super(message);
    this.name = "AiError";
    this.costUsd = costUsd;
  }
}

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function cleanList(items: string[], max: number): string[] {
  return items.map(clean).filter(Boolean).slice(0, max);
}

/** Tidy what the model wrote, and list what Thomas should check. */
export function finishMission(generated: GeneratedMission): {
  mission: MissionProposal;
  warnings: string[];
} {
  const mission: MissionProposal = {
    title: clean(generated.title).slice(0, 80),
    chapter: generated.chapter,
    difficulty: generated.difficulty,
    skills: [...new Set(generated.skills)],
    minutes: Math.min(90, Math.max(10, Math.round(generated.minutes))),
    materials: cleanList(generated.materials, 8),
    story: clean(generated.story),
    objective: clean(generated.objective),
    constraints: cleanList(generated.constraints, 4),
    success_criteria: cleanList(generated.success_criteria, 5),
    hint1: clean(generated.hint1),
    hint2: clean(generated.hint2),
    tonton_note: clean(generated.tonton_note),
    why: clean(generated.why),
  };

  const warnings: string[] = [];
  const unknown = draftUnknownBlocks(mission);
  if (unknown.length > 0) {
    warnings.push(
      `Blocs à vérifier dans mBlock : ${unknown.map((b) => `« ${b} »`).join(", ")}.`,
    );
  }
  const missing = (
    ["title", "story", "objective", "hint1", "hint2"] as const
  ).filter((field) => !mission[field]);
  if (
    missing.length > 0 ||
    mission.constraints.length === 0 ||
    mission.success_criteria.length === 0
  ) {
    throw new AiError("La mission inventée est incomplète. Réessaie.");
  }
  if (mission.story.length > 400) {
    warnings.push("L'histoire est un peu longue pour un enfant de 8 ans.");
  }
  return { mission, warnings };
}

/** The API surface used here, so tests can pass a fake client. */
export interface ClaudeClient {
  messages: {
    parse: Anthropic["messages"]["parse"];
  };
}

export function createClient(access: AiAccess): ClaudeClient {
  return new Anthropic({
    apiKey: access.apiKey,
    baseURL: access.baseURL,
    timeout: 5 * 60 * 1000,
  });
}

export async function generateMission(
  client: ClaudeClient,
  settings: AiSettings,
  request: GenerateRequest,
  missions: PastMission[],
): Promise<GenerationResult> {
  let response;
  try {
    response = await client.messages.parse({
      model: settings.model,
      max_tokens: MAX_TOKENS,
      system: [
        {
          type: "text",
          text: systemPrompt(),
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: userPrompt(request, missions) }],
      output_config: {
        effort: settings.effort,
        format: zodOutputFormat(GeneratedMissionSchema),
      },
    });
  } catch (error) {
    throw new AiError(describeApiError(error));
  }

  const costUsd = usageCostUsd(settings.model, response.usage);
  if (response.stop_reason === "refusal") {
    throw new AiError(
      "L'IA a refusé cette demande. Reformule ton envie et réessaie.",
      costUsd,
    );
  }
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new AiError("L'IA n'a pas fini sa mission. Réessaie.", costUsd);
  }
  try {
    const { mission, warnings } = finishMission(response.parsed_output);
    return { mission, warnings, costUsd, model: settings.model };
  } catch (error) {
    if (error instanceof AiError) throw new AiError(error.message, costUsd);
    throw error;
  }
}

/** A French message for Thomas, without technical details. */
export function describeApiError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) {
    return "La clé de l'IA n'est pas acceptée. Vérifie ANTHROPIC_API_KEY dans Netlify.";
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return "L'IA n'est pas autorisée pour ce site (crédits Netlify épuisés ou fonctions IA désactivées ?).";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "Trop de demandes à l'IA en ce moment. Réessaie dans une minute.";
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return "Impossible de joindre l'IA. Réessaie dans un moment.";
  }
  if (error instanceof Anthropic.APIError) {
    if (error.status === 402) {
      return "Plus de crédits pour l'IA sur Netlify ce mois-ci.";
    }
    if (error.status !== undefined && error.status >= 500) {
      return "L'IA est surchargée. Réessaie dans quelques minutes.";
    }
    return `L'IA a répondu par une erreur (${error.status ?? "inconnue"}).`;
  }
  return "L'IA n'a pas pu inventer de mission. Réessaie.";
}
