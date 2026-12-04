/**
 * Firebase Cloud Messaging (FCM): notifications for the Android app, through
 * the HTTP v1 API.
 *
 * Environment (see docs/applications-mobiles.md):
 * - FIREBASE_SERVICE_ACCOUNT: the service account key of the Firebase
 *   project (Project settings > Service accounts > Generate new private
 *   key), pasted as is or base64-encoded.
 */
import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import type { PushMessage } from "./push";

export interface ServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: KeyObject;
  tokenUri: string;
}

/**
 * The Android notification channel the app creates (src/lib/nativeApp.ts)
 * and declares as its default (android/app/src/main/res/values/strings.xml).
 */
export const ANDROID_CHANNEL = "missions";

const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const FCM_ORIGIN = "https://fcm.googleapis.com";
const REQUEST_TIMEOUT_MS = 10_000;
/** How long Google keeps trying to reach a device that is offline. */
const TTL_SECONDS = 7 * 24 * 60 * 60;

function parseServiceAccount(value: string): Record<string, unknown> {
  const text = value.trim();
  return JSON.parse(
    text.startsWith("{") ? text : Buffer.from(text, "base64").toString("utf8"),
  ) as Record<string, unknown>;
}

let cachedAccount: { source: string; account: ServiceAccount | null } | null = null;

/** The Firebase service account, or null when it is missing or unusable. */
export function fcmServiceAccount(env = process.env): ServiceAccount | null {
  const source = env.FIREBASE_SERVICE_ACCOUNT;
  if (!source) return null;
  if (cachedAccount?.source === source) return cachedAccount.account;

  let account: ServiceAccount | null = null;
  try {
    const json = parseServiceAccount(source);
    const { project_id, client_email, private_key, token_uri } = json;
    if (
      typeof project_id !== "string" ||
      typeof client_email !== "string" ||
      typeof private_key !== "string"
    ) {
      throw new Error("project_id, client_email or private_key is missing");
    }
    account = {
      projectId: project_id,
      clientEmail: client_email,
      privateKey: createPrivateKey(private_key.replace(/\\n/g, "\n")),
      tokenUri: typeof token_uri === "string" ? token_uri : DEFAULT_TOKEN_URI,
    };
  } catch (error) {
    console.error(
      "[push] FIREBASE_SERVICE_ACCOUNT is not a valid service account key:",
      error instanceof Error ? error.message : error,
    );
  }
  cachedAccount = { source, account };
  return account;
}

/** The signed JWT that is exchanged for an access token (RS256). */
export function fcmAssertion(
  account: ServiceAccount,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString(
    "base64url",
  );
  const claims = Buffer.from(
    JSON.stringify({
      iss: account.clientEmail,
      scope: SCOPE,
      aud: account.tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  ).toString("base64url");
  const signature = sign("RSA-SHA256", Buffer.from(`${header}.${claims}`), account.privateKey)
    .toString("base64url");
  return `${header}.${claims}.${signature}`;
}

let cachedToken: { clientEmail: string; value: string; expiresAt: number } | null = null;

/** An OAuth access token for FCM, reused until a minute before it expires. */
export async function fcmAccessToken(account: ServiceAccount): Promise<string> {
  if (
    cachedToken &&
    cachedToken.clientEmail === account.clientEmail &&
    cachedToken.expiresAt - 60_000 > Date.now()
  ) {
    return cachedToken.value;
  }
  const response = await fetch(account.tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: fcmAssertion(account),
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const data = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!response.ok || !data.access_token) {
    throw new Error(
      `Google refused the service account (${response.status}): ${data.error_description ?? "no reason given"}`,
    );
  }
  cachedToken = {
    clientEmail: account.clientEmail,
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return cachedToken.value;
}

/** Forgets the cached access token (tests, or after Google rejects it). */
export function resetFcmAccessToken(): void {
  cachedToken = null;
}

/** The FCM v1 request body for one device. */
export function fcmMessage(token: string, message: PushMessage) {
  return {
    message: {
      token,
      notification: { title: message.title, body: message.body },
      // Read by the app when the notification is tapped.
      data: { url: message.url, tag: message.tag },
      android: {
        priority: "HIGH",
        ttl: `${TTL_SECONDS}s`,
        collapse_key: message.tag.slice(0, 64),
        notification: {
          // A newer notification about the same thing replaces the older one.
          tag: message.tag,
          channel_id: ANDROID_CHANNEL,
          default_sound: true,
        },
      },
    },
  };
}

/**
 * - "sent": Google accepted the notification
 * - "gone": the token will never work again (app removed, token replaced,
 *   or a token from another Firebase project); forget it
 * - "failed": anything else
 */
export type FcmOutcome = "sent" | "gone" | "failed";

interface FcmError {
  error?: {
    status?: string;
    message?: string;
    details?: { errorCode?: string }[];
  };
}

export function fcmOutcome(status: number, body: FcmError): FcmOutcome {
  if (status >= 200 && status < 300) return "sent";
  const codes = [
    body.error?.status,
    ...(body.error?.details ?? []).map((detail) => detail.errorCode),
  ];
  if (codes.includes("UNREGISTERED") || codes.includes("SENDER_ID_MISMATCH")) {
    return "gone";
  }
  return "failed";
}

export async function sendFcm(
  account: ServiceAccount,
  token: string,
  message: PushMessage,
  origin = FCM_ORIGIN,
): Promise<FcmOutcome> {
  try {
    const response = await fetch(
      `${origin}/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await fcmAccessToken(account)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(fcmMessage(token, message)),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    const body = (await response.json().catch(() => ({}))) as FcmError;
    const outcome = fcmOutcome(response.status, body);
    if (outcome === "failed") {
      if (response.status === 401) resetFcmAccessToken();
      console.error(
        `[push] Firebase refused a notification (${response.status}):`,
        body.error?.message ?? "no reason given",
      );
    }
    return outcome;
  } catch (error) {
    console.error("[push] could not reach Firebase:", error);
    return "failed";
  }
}
