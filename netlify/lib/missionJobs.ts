/**
 * Mission generation runs in a background function (it can take a minute,
 * longer than a normal function may run). The admin creates a job, starts
 * the background function, then polls the job until it is done. Jobs and
 * the month's AI spending are kept in Netlify Blobs.
 */
import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import type {
  GenerateRequest,
  GenerationResult,
  JobStatus,
  MissionJob,
} from "../../src/missions";
import { BadRequestError } from "./http";
import type { PastMission, PastMissionStatus } from "./missionAi";
import { ensureSchema } from "./schema";

type Sql = NeonQueryFunction<false, false>;

export interface Job {
  id: string;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  request: GenerateRequest;
  missions: PastMission[];
  result?: GenerationResult;
  error?: string;
}

export interface MonthUsage {
  month: string;
  usd: number;
  count: number;
}

function store() {
  return getStore({ name: "mission-ai", consistency: "strong" });
}

const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isJobId(value: unknown): value is string {
  return typeof value === "string" && JOB_ID.test(value);
}

export function requireJobId(value: unknown): string {
  if (!isJobId(value)) throw new BadRequestError("Invalid job id");
  return value;
}

export async function createJob(
  request: GenerateRequest,
  missions: PastMission[],
): Promise<Job> {
  const now = new Date().toISOString();
  const job: Job = {
    id: randomUUID(),
    status: "queued",
    createdAt: now,
    updatedAt: now,
    request,
    missions,
  };
  await store().setJSON(`jobs/${job.id}`, job, { onlyIfNew: true });
  return job;
}

export async function readJob(id: string): Promise<Job | null> {
  return ((await store().get(`jobs/${id}`, { type: "json" })) as Job | null) ?? null;
}

/**
 * Move a queued job to "running". Only one caller wins, so starting the
 * background function twice doesn't call the AI twice.
 */
export async function claimJob(id: string): Promise<Job | null> {
  const entry = await store().getWithMetadata(`jobs/${id}`, { type: "json" });
  if (!entry?.etag) return null;
  const job = entry.data as Job;
  if (job.status !== "queued") return null;
  const running: Job = {
    ...job,
    status: "running",
    updatedAt: new Date().toISOString(),
  };
  const { modified } = await store().setJSON(`jobs/${id}`, running, {
    onlyIfMatch: entry.etag,
  });
  return modified ? running : null;
}

export async function finishJob(
  job: Job,
  outcome: { result: GenerationResult } | { error: string },
): Promise<void> {
  const finished: Job = {
    ...job,
    ...outcome,
    status: "result" in outcome ? "done" : "error",
    updatedAt: new Date().toISOString(),
  };
  await store().setJSON(`jobs/${job.id}`, finished);
}

/**
 * A job that never started (the background function didn't run) or got
 * stuck is reported as failed instead of keeping the admin waiting.
 */
const QUEUED_TIMEOUT_MS = 60 * 1000;
const RUNNING_TIMEOUT_MS = 16 * 60 * 1000;

/** What the admin sees of a job. */
export function viewJob(job: Job, now = Date.now()): MissionJob {
  const age = now - Date.parse(job.updatedAt);
  if (job.status === "queued" && age > QUEUED_TIMEOUT_MS) {
    return {
      id: job.id,
      status: "error",
      createdAt: job.createdAt,
      error: "La génération n'a pas démarré. Réessaie.",
    };
  }
  if (job.status === "running" && age > RUNNING_TIMEOUT_MS) {
    return {
      id: job.id,
      status: "error",
      createdAt: job.createdAt,
      error: "La génération a pris trop de temps. Réessaie.",
    };
  }
  return {
    id: job.id,
    status: job.status,
    createdAt: job.createdAt,
    result: job.result,
    error: job.error,
  };
}

// ---------------------------------------------------------------------------
// Spending per calendar month (UTC)

export function monthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export async function readUsage(month = monthKey()): Promise<MonthUsage> {
  const usage = (await store().get(`usage/${month}`, {
    type: "json",
  })) as MonthUsage | null;
  return usage ?? { month, usd: 0, count: 0 };
}

export async function addUsage(usd: number, month = monthKey()): Promise<void> {
  // Optimistic update: retry if another generation wrote in between.
  for (let attempt = 0; attempt < 5; attempt++) {
    const entry = await store().getWithMetadata(`usage/${month}`, {
      type: "json",
    });
    const current = (entry?.data as MonthUsage | undefined) ?? {
      month,
      usd: 0,
      count: 0,
    };
    const next: MonthUsage = {
      month,
      usd: current.usd + usd,
      count: current.count + 1,
    };
    const { modified } = await store().setJSON(
      `usage/${month}`,
      next,
      entry?.etag ? { onlyIfMatch: entry.etag } : { onlyIfNew: true },
    );
    if (modified) return;
  }
  throw new Error("Could not record the AI usage");
}

// ---------------------------------------------------------------------------
// What the nephew has done so far

const HARD_TEXT_MAX = 300;

/** Every mission in Thomas's order, with how the nephew did. */
export async function pastMissions(sql: Sql): Promise<PastMission[]> {
  await ensureSchema(sql);
  const rows = await sql`
    SELECT m.title, m.difficulty, m.is_draft, s.status, s.what_was_hard, s.hints_used
    FROM missions m
    LEFT JOIN LATERAL (
      SELECT status, what_was_hard, hints_used FROM submissions
      WHERE mission_id = m.id
      ORDER BY (status = 'approved') DESC, submitted_at DESC
      LIMIT 1
    ) s ON TRUE
    ORDER BY m.position ASC NULLS LAST, m.created_at ASC, m.id ASC
  `;
  return rows.map((row) => {
    let status: PastMissionStatus = "not-started";
    if (row.status === "approved") status = "done";
    else if (row.status === "needs_work") status = "needs-work";
    else if (row.status === "pending") status = "submitted";
    else if (row.is_draft) status = "draft";
    const hard =
      typeof row.what_was_hard === "string" && row.what_was_hard.trim()
        ? row.what_was_hard.trim().slice(0, HARD_TEXT_MAX)
        : null;
    const hints = typeof row.hints_used === "number" ? row.hints_used : null;
    return { title: row.title, difficulty: row.difficulty, status, hard, hints };
  });
}
