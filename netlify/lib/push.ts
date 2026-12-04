/**
 * Push notifications, to the website and to the Android and iOS apps.
 *
 * Each device that turns notifications on is stored with the role it asked
 * for: "kid" devices hear about reviews and new missions, "admin" devices
 * hear about new submissions.
 *
 * - Browsers and home-screen web apps: Web Push (VAPID), in
 *   push_subscriptions.
 * - The iOS app: Apple's push service (APNs), in native_push_tokens.
 * - The Android app: Firebase Cloud Messaging (FCM), in native_push_tokens.
 */
import type { NeonQueryFunction } from "@neondatabase/serverless";
import webpush from "web-push";
import { ApnsClient, apnsConfig, type ApnsEnvironment } from "./apns";
import { fcmServiceAccount, sendFcm, type ServiceAccount } from "./fcm";

type Sql = NeonQueryFunction<false, false>;

export type PushAudience = "kid" | "admin";

export interface PushMessage {
  title: string;
  body: string;
  /** Page to open when the notification is tapped. */
  url: string;
  /** Notifications with the same tag replace each other on the device. */
  tag: string;
}

export interface PushResult {
  /**
   * "sent": at least one device accepted it; "no-devices": nobody in that
   * audience has notifications on; "failed": every delivery failed;
   * "off": no push service is configured (no VAPID keys, APNs key or
   * Firebase service account).
   */
  status: "sent" | "no-devices" | "failed" | "off";
  /** How many devices accepted the notification. */
  devices: number;
}

/** How long push services keep trying to reach a device that is offline. */
const PUSH_TTL_SECONDS = 7 * 24 * 60 * 60;
const PUSH_TIMEOUT_MS = 10_000;
// Push services only accept short URL-safe topics.
const TOPIC_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

/** "tonton@example.com" is a common mistake for "mailto:tonton@example.com". */
function vapidSubject(subject: string): string {
  return /^[^:]+@/.test(subject) ? `mailto:${subject}` : subject;
}

export function isPushConfigured(): boolean {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  return Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT);
}

function configureVapid(): boolean {
  if (!isPushConfigured()) return false;
  try {
    webpush.setVapidDetails(
      vapidSubject(process.env.VAPID_SUBJECT!),
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    return true;
  } catch (error) {
    console.error("[push] invalid VAPID configuration:", error);
    return false;
  }
}

/** Which push services the server can send through. */
export function pushServices() {
  return {
    web: isPushConfigured(),
    ios: apnsConfig() !== null,
    android: fcmServiceAccount() !== null,
  };
}

// Postgres error codes when two function instances create the table at the
// same time: the other one won, which is fine.
const ALREADY_CREATED = new Set(["42P07", "23505"]);

let schemaReady: Promise<void> | null = null;

/**
 * Brings older databases up to date, once per function instance:
 * - push_subscriptions gets a role column (devices registered before roles
 *   existed are the nephew's, so they default to "kid");
 * - native_push_tokens is created for the Android and iOS apps.
 */
export function ensurePushSchema(sql: Sql): Promise<void> {
  schemaReady ??= (async () => {
    const [existing] = await sql`
      SELECT
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = 'push_subscriptions'
            AND column_name = 'role'
        ) AS has_role,
        EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = current_schema()
            AND table_name = 'native_push_tokens'
        ) AS has_native_tokens
    `;
    if (!existing.has_role) {
      await sql`
        ALTER TABLE push_subscriptions
        ADD COLUMN IF NOT EXISTS role VARCHAR(10) NOT NULL DEFAULT 'kid'
        CHECK (role IN ('kid', 'admin'))
      `;
    }
    if (!existing.has_native_tokens) {
      try {
        await sql`
          CREATE TABLE IF NOT EXISTS native_push_tokens (
            id SERIAL PRIMARY KEY,
            token TEXT UNIQUE NOT NULL,
            platform VARCHAR(10) NOT NULL CHECK (platform IN ('ios', 'android')),
            role VARCHAR(10) NOT NULL DEFAULT 'kid' CHECK (role IN ('kid', 'admin')),
            apns_environment VARCHAR(10)
              CHECK (apns_environment IN ('production', 'sandbox')),
            created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
          )
        `;
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (typeof code !== "string" || !ALREADY_CREATED.has(code)) throw error;
      }
    }
  })().catch((error) => {
    schemaReady = null;
    throw error;
  });
  return schemaReady;
}

interface SubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** The push service's host name, for logs (the full endpoint is a secret). */
function pushService(endpoint: string): string {
  try {
    return new URL(endpoint).hostname;
  } catch {
    return "unknown push service";
  }
}

type Delivery = "sent" | "gone" | "failed";

async function deliver(
  sql: Sql,
  row: SubscriptionRow,
  payload: string,
  topic: string | undefined,
): Promise<Delivery> {
  try {
    await webpush.sendNotification(
      { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
      payload,
      {
        TTL: PUSH_TTL_SECONDS,
        urgency: "high",
        topic,
        timeout: PUSH_TIMEOUT_MS,
      },
    );
    return "sent";
  } catch (error) {
    const { statusCode, body, message } = error as {
      statusCode?: number;
      body?: string;
      message?: string;
    };
    if (statusCode === 404 || statusCode === 410) {
      // The device turned notifications off or the subscription expired.
      try {
        await sql`DELETE FROM push_subscriptions WHERE endpoint = ${row.endpoint}`;
      } catch (deleteError) {
        console.error("[push] could not remove an expired device:", deleteError);
      }
      return "gone";
    }
    console.error(
      `[push] ${pushService(row.endpoint)} refused a notification (${statusCode ?? "no response"}):`,
      body || message,
    );
    return "failed";
  }
}

interface NativeTokenRow {
  token: string;
  platform: "ios" | "android";
  apns_environment: ApnsEnvironment | null;
}

async function forgetToken(sql: Sql, token: string): Promise<void> {
  try {
    await sql`DELETE FROM native_push_tokens WHERE token = ${token}`;
  } catch (error) {
    console.error("[push] could not remove an expired app token:", error);
  }
}

/**
 * Tokens from Xcode builds only work with Apple's sandbox, those from
 * TestFlight or the App Store only in production, and nothing in a token
 * says which. Try the environment that worked last time first (production
 * for a new token), then the other one, and remember which one worked.
 */
async function deliverApns(
  sql: Sql,
  apns: ApnsClient,
  row: NativeTokenRow,
  message: PushMessage,
): Promise<Delivery> {
  const order: ApnsEnvironment[] =
    row.apns_environment === "sandbox"
      ? ["sandbox", "production"]
      : ["production", "sandbox"];
  for (const environment of order) {
    const outcome = await apns.send(row.token, message, environment);
    if (outcome === "sent") {
      if (row.apns_environment !== environment) {
        try {
          await sql`
            UPDATE native_push_tokens SET apns_environment = ${environment}
            WHERE token = ${row.token}
          `;
        } catch (error) {
          console.error("[push] could not save an app token's environment:", error);
        }
      }
      return "sent";
    }
    if (outcome === "gone") {
      await forgetToken(sql, row.token);
      return "gone";
    }
    if (outcome === "failed") return "failed";
    // "wrong-environment": try the other one.
  }
  // Neither environment knows this token.
  await forgetToken(sql, row.token);
  return "gone";
}

async function deliverFcm(
  sql: Sql,
  account: ServiceAccount,
  row: NativeTokenRow,
  message: PushMessage,
): Promise<Delivery> {
  const outcome = await sendFcm(account, row.token, message);
  if (outcome === "gone") await forgetToken(sql, row.token);
  return outcome;
}

/**
 * Send a notification to every device of an audience. Never throws: a
 * notification that cannot be delivered must not fail the request that
 * triggered it.
 */
export async function notify(
  sql: Sql,
  audience: PushAudience,
  message: PushMessage,
): Promise<PushResult> {
  const web = configureVapid();
  const apnsSettings = apnsConfig();
  const fcm = fcmServiceAccount();
  if (!web && !apnsSettings && !fcm) return { status: "off", devices: 0 };

  const apns = apnsSettings ? new ApnsClient(apnsSettings) : null;
  try {
    await ensurePushSchema(sql);
    const [browsers, apps] = (await Promise.all([
      web
        ? sql`
            SELECT endpoint, p256dh, auth FROM push_subscriptions
            WHERE role = ${audience}
          `
        : [],
      sql`
        SELECT token, platform, apns_environment FROM native_push_tokens
        WHERE role = ${audience}
      `,
    ])) as [SubscriptionRow[], NativeTokenRow[]];

    const payload = JSON.stringify(message);
    const topic = TOPIC_PATTERN.test(message.tag) ? message.tag : undefined;
    const deliveries = await Promise.all([
      ...browsers.map((row) => deliver(sql, row, payload, topic)),
      ...apps.map((row): Promise<Delivery> => {
        // A device of a platform the server can no longer reach.
        if (row.platform === "ios") {
          return apns ? deliverApns(sql, apns, row, message) : Promise.resolve("failed");
        }
        return fcm ? deliverFcm(sql, fcm, row, message) : Promise.resolve("failed");
      }),
    ]);

    const sent = deliveries.filter((d) => d === "sent").length;
    const failed = deliveries.filter((d) => d === "failed").length;
    if (sent > 0) return { status: "sent", devices: sent };
    return { status: failed > 0 ? "failed" : "no-devices", devices: 0 };
  } catch (error) {
    console.error("[push] could not send notifications:", error);
    return { status: "failed", devices: 0 };
  } finally {
    apns?.close();
  }
}

// ---------------------------------------------------------------------------
// What each notification says

const BODY_LENGTH = 120;

/** One line of at most `max` characters. */
export function excerpt(text: string, max = BODY_LENGTH): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
}

/** For Thomas, when his nephew sends a mission. */
export function newSubmissionMessage(submission: {
  id: number;
  mission_title: string;
  what_happened: string;
}): PushMessage {
  return {
    title: "📬 Nouvelle mission à valider",
    body: `${submission.mission_title} : ${excerpt(submission.what_happened)}`,
    url: "/admin",
    tag: `submission-${submission.id}`,
  };
}

/** For the nephew, when a new mission is waiting for him. */
export function newMissionMessage(mission: {
  id: number;
  title: string;
}): PushMessage {
  return {
    title: "🚀 Nouvelle mission !",
    body: `« ${mission.title} » t'attend. À toi de jouer !`,
    url: "/",
    tag: `mission-${mission.id}`,
  };
}

export interface ReviewState {
  status: "pending" | "approved" | "needs_work";
  review_notes: string | null;
}

/**
 * What to tell the nephew after Thomas reviews a submission, or null when
 * nothing changed for him (same answer, or moved back to "pending").
 */
export function reviewMessage(
  previous: ReviewState,
  next: ReviewState,
  submission: { id: number; mission_title: string },
  nextMissionReady = false,
): PushMessage | null {
  const tag = `review-${submission.id}`;
  const title = `« ${submission.mission_title} »`;

  if (next.status !== previous.status) {
    if (next.status === "approved") {
      return {
        title: "🎉 Mission validée !",
        body: nextMissionReady
          ? `Bravo pour ${title} ! Ta prochaine mission t'attend.`
          : `Bravo pour ${title} !`,
        url: "/",
        tag,
      };
    }
    if (next.status === "needs_work") {
      return {
        title: "💪 Tonton Toto a répondu",
        body: `Jette un œil à ses conseils pour ${title}.`,
        url: "/",
        tag,
      };
    }
    return null;
  }

  if (
    next.status !== "pending" &&
    next.review_notes &&
    next.review_notes !== previous.review_notes
  ) {
    return {
      title: "💬 Nouveau message de Tonton Toto",
      body: `À propos de ${title}.`,
      url: "/",
      tag,
    };
  }

  return null;
}
