import { neon } from "@neondatabase/serverless";
import webpush from "web-push";
import { authorize } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import {
  oneOf,
  optionalMediaUrl,
  optionalString,
  requireId,
  requireString,
} from "../lib/validate";

// Module-level log - if you don't see this, imports are failing
console.log("📦 Submissions module loaded", {
  hasDbUrl: !!process.env.DATABASE_URL,
  hasVapidPublic: !!process.env.VAPID_PUBLIC_KEY,
  hasVapidPrivate: !!process.env.VAPID_PRIVATE_KEY,
  hasVapidSubject: !!process.env.VAPID_SUBJECT,
});

// Configure web-push with VAPID keys
if (
  process.env.VAPID_PUBLIC_KEY &&
  process.env.VAPID_PRIVATE_KEY &&
  process.env.VAPID_SUBJECT
) {
  console.log("🔑 Configuring VAPID...");
  try {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT,
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY,
    );
    console.log("✅ VAPID configured successfully");
  } catch (err) {
    console.error("❌ VAPID configuration failed:", err);
  }
}

interface PushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

// Helper to identify push service from endpoint
function getPushServiceType(endpoint: string): string {
  if (endpoint.includes("web.push.apple.com")) return "Apple (iOS/Safari)";
  if (endpoint.includes("fcm.googleapis.com"))
    return "Google FCM (Android/Chrome)";
  if (endpoint.includes("mozilla.com")) return "Mozilla (Firefox)";
  if (endpoint.includes("windows.com")) return "Microsoft (Edge)";
  return "Unknown";
}

async function sendPushNotifications(
  sql: ReturnType<typeof neon<false, false>>,
  title: string,
  body: string,
) {
  console.log("🔔 sendPushNotifications called", { title, body });

  // Skip if VAPID not configured
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    console.log("⚠️ VAPID keys not configured, skipping push notifications");
    return;
  }

  console.log("✅ VAPID keys are configured");

  try {
    console.log("📋 Fetching push subscriptions from database...");
    const subscriptions = (await sql`
      SELECT endpoint, p256dh, auth FROM push_subscriptions
    `) as PushSubscription[];

    console.log(`📊 Found ${subscriptions.length} subscription(s)`);

    if (subscriptions.length === 0) {
      console.log("⚠️ No subscriptions to send to");
      return;
    }

    // Log subscription details
    subscriptions.forEach((sub, index) => {
      const serviceType = getPushServiceType(sub.endpoint);
      console.log(`  📱 Subscription ${index + 1}:`, {
        serviceType,
        endpointPreview: sub.endpoint.substring(0, 80) + "...",
        hasP256dh: !!sub.p256dh,
        hasAuth: !!sub.auth,
        p256dhLength: sub.p256dh?.length,
        authLength: sub.auth?.length,
      });
    });

    const payload = JSON.stringify({ title, body });
    console.log("📦 Payload:", payload);

    const results = await Promise.allSettled(
      subscriptions.map(async (sub: PushSubscription, index: number) => {
        const serviceType = getPushServiceType(sub.endpoint);
        console.log(
          `🚀 [${index + 1}/${
            subscriptions.length
          }] Sending to ${serviceType}...`,
        );

        try {
          const result = await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payload,
          );

          console.log(`✅ [${index + 1}] Success!`, {
            statusCode: result.statusCode,
            headers: result.headers,
          });

          return { success: true, endpoint: sub.endpoint };
        } catch (error: unknown) {
          const webPushError = error as {
            statusCode?: number;
            body?: string;
            headers?: Record<string, string>;
            message?: string;
          };

          console.error(`❌ [${index + 1}] Failed to send to ${serviceType}:`, {
            statusCode: webPushError.statusCode,
            body: webPushError.body,
            headers: webPushError.headers,
            message: webPushError.message,
            endpoint: sub.endpoint.substring(0, 80) + "...",
          });

          // If subscription is expired or invalid, remove it
          if (
            webPushError.statusCode === 404 ||
            webPushError.statusCode === 410
          ) {
            console.log(
              `🗑️ Removing expired/invalid subscription (${webPushError.statusCode})`,
            );
            await sql`DELETE FROM push_subscriptions WHERE endpoint = ${sub.endpoint}`;
          }

          throw error;
        }
      }),
    );

    // Summary
    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;
    console.log(
      `📊 Push notification summary: ${succeeded} succeeded, ${failed} failed`,
    );
  } catch (error) {
    console.error("❌ Error in sendPushNotifications:", error);
  }
}

const STATUSES = ["pending", "approved", "needs_work"] as const;

export default async (req: Request) =>
  handle("submissions", async () => {
    // The nephew reads and sends submissions; only Thomas reviews them.
    const denied = await authorize(
      req,
      req.method === "PATCH" ? "admin" : "family",
    );
    if (denied) return denied;

    const sql = neon(process.env.DATABASE_URL!);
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

      const result = await sql`
        INSERT INTO submissions (mission_id, what_happened, what_was_hard, media_url, media_url_2, status)
        VALUES (${missionId}, ${whatHappened}, ${whatWasHard}, ${mediaUrl}, ${mediaUrl2}, 'pending')
        RETURNING *
      `;
      return json(result[0], 201);
    }

    if (req.method === "PATCH") {
      const body = await readJson(req);
      const id = requireId(body.id);
      const status =
        body.status === undefined
          ? "pending"
          : oneOf(body.status, "status", STATUSES);
      const reviewNotes = optionalString(
        body.review_notes,
        "review_notes",
        5_000,
      );

      const isReviewing = status === "approved" || status === "needs_work";
      const reviewedAt = isReviewing ? new Date().toISOString() : null;

      const result = await sql`
        UPDATE submissions
        SET
          reviewed = ${isReviewing},
          review_notes = ${reviewNotes},
          status = ${status},
          reviewed_at = ${reviewedAt}
        WHERE id = ${id}
        RETURNING *, (SELECT title FROM missions WHERE id = submissions.mission_id) as mission_title
      `;
      if (result.length === 0) {
        return errorResponse(404, "Submission not found");
      }
      const submission = result[0];

      if (isReviewing) {
        const title =
          status === "approved"
            ? "🎉 Mission validée !"
            : "💪 Tonton Toto a répondu";
        const message =
          status === "approved"
            ? `Bravo pour "${submission.mission_title}" !`
            : `Jette un œil aux conseils pour "${submission.mission_title}"`;
        await sendPushNotifications(sql, title, message);
      }

      return json(submission);
    }

    return errorResponse(405, "Method not allowed");
  });
