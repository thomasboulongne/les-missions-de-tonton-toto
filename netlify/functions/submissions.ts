import type { Context } from "@netlify/functions";
import { db } from "../lib/db";
import { authorize } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { currentMission } from "../lib/missions";
import { ensureSchema } from "../lib/schema";
import {
  newSubmissionMessage,
  notify,
  reviewMessage,
  type ReviewState,
} from "../lib/push";
import {
  oneOf,
  optionalCount,
  optionalMediaUrl,
  optionalProgram,
  optionalString,
  requireId,
  requireString,
} from "../lib/validate";

const STATUSES = ["pending", "approved", "needs_work"] as const;

export default async (req: Request, context?: Context) =>
  handle("submissions", async () => {
    // The nephew reads and sends submissions; only Thomas reviews them.
    const denied = await authorize(
      req,
      req.method === "PATCH" ? "admin" : "family",
    );
    if (denied) return denied;

    const sql = db();
    await ensureSchema(sql);
    const url = new URL(req.url);

    if (req.method === "GET") {
      const missionId = url.searchParams.get("mission_id");
      const unreviewed = url.searchParams.get("unreviewed");
      const reviewedSince = url.searchParams.get("reviewed_since");

      if (missionId) {
        const submissions = await sql`
          SELECT s.*, m.title as mission_title
          FROM submissions s
          JOIN missions m ON s.mission_id = m.id
          WHERE s.mission_id = ${requireId(missionId, "mission_id")}
          ORDER BY s.submitted_at DESC
        `;
        return json(submissions);
      }

      if (unreviewed === "true") {
        const submissions = await sql`
          SELECT s.*, m.title as mission_title
          FROM submissions s
          JOIN missions m ON s.mission_id = m.id
          WHERE s.status = 'pending'
          ORDER BY s.submitted_at DESC
        `;
        return json(submissions);
      }

      if (reviewedSince) {
        const since = new Date(reviewedSince);
        if (Number.isNaN(since.getTime())) {
          return errorResponse(400, "reviewed_since must be a date");
        }
        const submissions = await sql`
          SELECT s.*, m.title as mission_title
          FROM submissions s
          JOIN missions m ON s.mission_id = m.id
          WHERE s.reviewed_at > ${since.toISOString()}
          ORDER BY s.reviewed_at DESC
        `;
        return json(submissions);
      }

      const submissions = await sql`
        SELECT s.*, m.title as mission_title
        FROM submissions s
        JOIN missions m ON s.mission_id = m.id
        ORDER BY s.submitted_at DESC
      `;
      return json(submissions);
    }

    if (req.method === "POST") {
      const body = await readJson(req);
      const missionId = requireId(body.mission_id, "mission_id");
      const whatHappened = requireString(
        body.what_happened,
        "what_happened",
        5_000,
      );
      const whatWasHard = optionalString(
        body.what_was_hard,
        "what_was_hard",
        5_000,
      );
      const mediaUrl = optionalMediaUrl(body.media_url, "media_url");
      const mediaUrl2 = optionalMediaUrl(body.media_url_2, "media_url_2");
      // How many of the mission's two hints he opened before sending.
      const hintsUsed = optionalCount(body.hints_used, "hints_used", 2);
      // The mission's program from the atelier, for Thomas to review.
      const program = optionalProgram(body.program, "program");

      const result = await sql`
        INSERT INTO submissions (mission_id, what_happened, what_was_hard, media_url, media_url_2, status, hints_used, program)
        VALUES (${missionId}, ${whatHappened}, ${whatWasHard}, ${mediaUrl}, ${mediaUrl2}, 'pending', ${hintsUsed}, ${program === null ? null : JSON.stringify(program)}::jsonb)
        RETURNING *, (SELECT title FROM missions WHERE id = submissions.mission_id) AS mission_title
      `;
      const submission = result[0];

      // Tell Thomas, without making his nephew wait for the push services.
      const notification = notify(
        sql,
        "admin",
        newSubmissionMessage({
          id: submission.id,
          mission_title: submission.mission_title ?? "Mission",
          what_happened: whatHappened,
        }),
      );
      if (context?.waitUntil) context.waitUntil(notification);
      else await notification;

      return json(submission, 201);
    }

    if (req.method === "PATCH") {
      const body = await readJson(req);
      const id = requireId(body.id);

      const rows = await sql`
        SELECT status, review_notes FROM submissions WHERE id = ${id}
      `;
      if (rows.length === 0) {
        return errorResponse(404, "Submission not found");
      }
      const previous: ReviewState = {
        status: rows[0].status ?? "pending",
        review_notes: rows[0].review_notes ?? null,
      };

      // Fields left out of the body keep their current value.
      const next: ReviewState = {
        status:
          body.status === undefined
            ? previous.status
            : oneOf(body.status, "status", STATUSES),
        review_notes:
          body.review_notes === undefined
            ? previous.review_notes
            : optionalString(body.review_notes, "review_notes", 5_000),
      };
      const changed =
        next.status !== previous.status ||
        next.review_notes !== previous.review_notes;

      // reviewed_at is how the nephew's app spots a new answer, so it only
      // moves when the answer changes.
      const keepReviewedAt = next.status !== "pending" && !changed;
      const reviewedAt =
        next.status === "pending" ? null : new Date().toISOString();

      const result = await sql`
        UPDATE submissions
        SET
          reviewed = ${next.status !== "pending"},
          review_notes = ${next.review_notes},
          status = ${next.status},
          reviewed_at = CASE
            WHEN ${keepReviewedAt}::boolean THEN reviewed_at
            ELSE ${reviewedAt}::timestamptz
          END
        WHERE id = ${id}
        RETURNING *, (SELECT title FROM missions WHERE id = submissions.mission_id) AS mission_title
      `;
      if (result.length === 0) {
        return errorResponse(404, "Submission not found");
      }
      const submission = result[0];

      const approvedNow =
        next.status === "approved" && previous.status !== "approved";
      const nextMissionReady = approvedNow
        ? (await currentMission(sql)) !== null
        : false;
      const message = reviewMessage(
        previous,
        next,
        { id, mission_title: submission.mission_title ?? "Mission" },
        nextMissionReady,
      );
      // Thomas sees whether his nephew was told, so wait for the result.
      const notification = message ? await notify(sql, "kid", message) : null;

      return json({ ...submission, notification });
    }

    return errorResponse(405, "Method not allowed");
  });
