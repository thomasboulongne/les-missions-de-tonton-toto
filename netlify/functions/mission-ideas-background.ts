/**
 * Runs a mission generation job created by mission-ideas (POST { job }).
 *
 * A background function (the "-background" name is what makes it one):
 * Netlify answers 202 straight away and lets it run for up to 15 minutes,
 * so the result and any error go into the job, which the admin polls. Errors are caught here, because a background function
 * that throws is started again by Netlify, and that would pay twice.
 */
import { authorize } from "../lib/auth";
import { BadRequestError, readJson } from "../lib/http";
import {
  AiError,
  aiAccess,
  aiSettings,
  createClient,
  generateMission,
  type ClaudeClient,
} from "../lib/missionAi";
import {
  addUsage,
  claimJob,
  finishJob,
  isJobId,
  readJob,
  requireJobId,
} from "../lib/missionJobs";

/** Swapped in tests. */
export const deps = {
  client: (): ClaudeClient | null => {
    const access = aiAccess();
    return access ? createClient(access) : null;
  },
};

export default async (req: Request) => {
  try {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const denied = await authorize(req, "admin");
    const body = await readJson(req).catch(() => ({}) as Record<string, unknown>);
    if (denied) {
      // Tell the admin page why nothing happens.
      const id = isJobId(body.job) ? body.job : null;
      const job = id ? await readJob(id) : null;
      if (job?.status === "queued") {
        await finishJob(job, { error: "Accès refusé : reconnecte-toi." });
      }
      return denied;
    }

    const job = await claimJob(requireJobId(body.job));
    if (!job) return new Response(null, { status: 204 });

    const client = deps.client();
    if (!client) {
      await finishJob(job, { error: "L'IA n'est pas configurée." });
      return new Response(null, { status: 204 });
    }

    try {
      const result = await generateMission(
        client,
        aiSettings(),
        job.request,
        job.missions,
      );
      await addUsage(result.costUsd).catch((error) =>
        console.error("[mission-ideas] usage not recorded", error),
      );
      await finishJob(job, { result });
    } catch (error) {
      if (error instanceof AiError) {
        if (error.costUsd > 0) await addUsage(error.costUsd).catch(() => {});
      } else {
        console.error("[mission-ideas] generation failed", error);
      }
      await finishJob(job, {
        error:
          error instanceof AiError
            ? error.message
            : "L'IA n'a pas pu inventer de mission. Réessaie.",
      });
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof BadRequestError) {
      return new Response(null, { status: 400 });
    }
    console.error("[mission-ideas] background job failed", error);
    return new Response(null, { status: 500 });
  }
};
