/**
 * The AI mission generator, from the admin: start a job, run it in the
 * background function, and poll it until the mission is ready.
 */
import { ApiError, jsonBody, request } from "./api";
import type {
  GenerateRequest,
  GenerationResult,
  MissionAiStatus,
  MissionJob,
} from "../missions";

const POLL_INTERVAL_MS = 2_500;
const MAX_WAIT_MS = 5 * 60 * 1000;

export function getMissionAiStatus(): Promise<MissionAiStatus> {
  return request<MissionAiStatus>("mission-ideas");
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

/** French messages for what the server can refuse. */
function explain(error: unknown): Error {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return new Error("Le budget IA de ce mois-ci est dépensé.");
    }
    if (error.status === 503) {
      return new Error("L'IA n'est pas disponible sur ce site.");
    }
  }
  return error instanceof Error ? error : new Error(String(error));
}

/** Ask the AI for a new mission. Takes about 20 seconds to a minute. */
export async function inventMission(
  input: GenerateRequest,
  signal?: AbortSignal,
): Promise<GenerationResult> {
  let job: string;
  try {
    ({ job } = await request<{ job: string }>(
      "mission-ideas",
      { ...jsonBody("POST", input), signal },
    ));
  } catch (error) {
    throw explain(error);
  }

  // Netlify answers 202 at once and runs the job in the background.
  const started = await fetch("/.netlify/functions/mission-ideas-background", {
    ...jsonBody("POST", { job }),
    signal,
  });
  if (!started.ok) {
    throw new Error(`La génération n'a pas pu démarrer (${started.status}).`);
  }

  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS, signal);
    const status = await request<MissionJob>(
      `mission-ideas?job=${encodeURIComponent(job)}`,
      { signal },
    );
    if (status.status === "done" && status.result) return status.result;
    if (status.status === "error") {
      throw new Error(status.error ?? "L'IA n'a pas pu inventer de mission.");
    }
  }
  throw new Error("L'IA met trop de temps à répondre. Réessaie.");
}

/** "0,08 $" */
export function formatUsd(usd: number): string {
  return `${usd.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} $`;
}
