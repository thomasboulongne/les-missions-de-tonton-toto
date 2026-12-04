/**
 * Mission ideas from AI, for Thomas only.
 *
 * GET               whether the AI can be used, and this month's spending
 * GET ?job=<id>     a generation job and, once done, its mission
 * POST              start a job: { difficulty?, chapter?, wish?, avoid? }
 *
 * After a POST, the admin starts mission-ideas-background with the job id
 * and polls GET ?job= until the job is done.
 */
import { authorize } from "../lib/auth";
import { db } from "../lib/db";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { NETLIFY_CREDITS_PER_USD, aiAccess, aiSettings } from "../lib/missionAi";
import {
  createJob,
  pastMissions,
  readJob,
  readUsage,
  requireJobId,
  viewJob,
} from "../lib/missionJobs";
import { oneOf, optionalString, stringArray } from "../lib/validate";
import {
  CHAPTERS,
  type GenerateRequest,
  type MissionAiStatus,
} from "../../src/missions";

const DIFFICULTIES = ["easy", "tricky", "expert"] as const;
const CHAPTER_IDS = CHAPTERS.map((chapter) => chapter.id);

async function aiStatus(): Promise<MissionAiStatus> {
  const settings = aiSettings();
  const access = aiAccess();
  const usage = await readUsage();
  let reason: MissionAiStatus["reason"];
  if (!access) reason = "no-key";
  else if (settings.monthlyBudgetUsd === 0) reason = "disabled";
  else if (usage.usd >= settings.monthlyBudgetUsd) reason = "budget";
  return {
    available: reason === undefined,
    reason,
    model: settings.model,
    viaNetlify: access?.viaNetlify ?? false,
    creditsPerUsd: NETLIFY_CREDITS_PER_USD,
    month: {
      usd: usage.usd,
      count: usage.count,
      budgetUsd: settings.monthlyBudgetUsd,
    },
  };
}

function readRequest(body: Record<string, unknown>): GenerateRequest {
  const request: GenerateRequest = {};
  if (body.difficulty !== undefined && body.difficulty !== null) {
    request.difficulty = oneOf(body.difficulty, "difficulty", DIFFICULTIES);
  }
  if (body.chapter !== undefined && body.chapter !== null) {
    request.chapter = oneOf(body.chapter, "chapter", CHAPTER_IDS);
  }
  const wish = optionalString(body.wish, "wish", 600);
  if (wish) request.wish = wish.trim();
  if (body.avoid !== undefined) {
    request.avoid = stringArray(body.avoid, "avoid", {
      maxItems: 10,
      maxLength: 120,
    });
  }
  return request;
}

export default async (req: Request) =>
  handle("mission-ideas", async () => {
    const denied = await authorize(req, "admin");
    if (denied) return denied;

    if (req.method === "GET") {
      const id = new URL(req.url).searchParams.get("job");
      if (id) {
        const job = await readJob(requireJobId(id));
        if (!job) return errorResponse(404, "Job not found");
        return json(viewJob(job));
      }
      return json(await aiStatus());
    }

    if (req.method === "POST") {
      const request = readRequest(await readJson(req));
      const status = await aiStatus();
      if (!status.available) {
        return status.reason === "budget"
          ? errorResponse(429, "This month's AI budget is spent")
          : errorResponse(503, "AI is not available");
      }
      const job = await createJob(request, await pastMissions(db()));
      return json({ job: job.id }, 202);
    }

    return errorResponse(405, "Method not allowed");
  });
