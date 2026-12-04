/**
 * Apple Push Notification service (APNs): notifications for the iOS app.
 *
 * Uses a token-based key (.p8) rather than a certificate: one key works for
 * development and production builds and never expires.
 *
 * Environment (see docs/applications-mobiles.md):
 * - APNS_KEY_ID: the key's 10-character ID
 * - APNS_TEAM_ID: the Apple Developer team ID
 * - APNS_PRIVATE_KEY: the contents of the AuthKey_<key id>.p8 file
 * - APNS_BUNDLE_ID (optional): the app's bundle ID, by default the one in
 *   capacitor.config.ts
 */
import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { connect, constants, type ClientHttp2Session } from "node:http2";
import type { PushMessage } from "./push";

export type ApnsEnvironment = "production" | "sandbox";

/**
 * Apps built from Xcode get tokens for the sandbox; TestFlight, App Store
 * and Ad Hoc builds get production ones.
 */
export const APNS_ORIGINS: Record<ApnsEnvironment, string> = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com",
};

export const DEFAULT_BUNDLE_ID = "com.thomasboulongne.tontontoto";

export interface ApnsConfig {
  keyId: string;
  teamId: string;
  privateKey: KeyObject;
  bundleId: string;
}

/**
 * Accepts the .p8 file as pasted in Netlify (several lines), squeezed onto
 * one line with literal "\n", or base64-encoded.
 */
function readPrivateKey(value: string): KeyObject {
  let pem = value.trim().replace(/\\n/g, "\n");
  if (!pem.includes("-----BEGIN")) {
    pem = Buffer.from(pem, "base64").toString("utf8");
  }
  return createPrivateKey(pem);
}

let cachedConfig: { source: string; config: ApnsConfig | null } | null = null;

/** The APNs settings, or null when they are missing or unusable. */
export function apnsConfig(env = process.env): ApnsConfig | null {
  const { APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, APNS_BUNDLE_ID } = env;
  if (!APNS_KEY_ID || !APNS_TEAM_ID || !APNS_PRIVATE_KEY) return null;

  const source = [APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, APNS_BUNDLE_ID].join("|");
  if (cachedConfig?.source === source) return cachedConfig.config;

  let config: ApnsConfig | null = null;
  try {
    config = {
      keyId: APNS_KEY_ID.trim(),
      teamId: APNS_TEAM_ID.trim(),
      privateKey: readPrivateKey(APNS_PRIVATE_KEY),
      bundleId: APNS_BUNDLE_ID?.trim() || DEFAULT_BUNDLE_ID,
    };
  } catch (error) {
    console.error("[push] APNS_PRIVATE_KEY is not a valid .p8 key:", error);
  }
  cachedConfig = { source, config };
  return config;
}

// APNs refuses tokens older than an hour and too many new ones: sign one
// and reuse it for 50 minutes.
const JWT_LIFETIME_SECONDS = 50 * 60;
let cachedJwt: { keyId: string; teamId: string; issuedAt: number; jwt: string } | null =
  null;

/** The provider token: a JWT signed with the .p8 key (ES256). */
export function apnsJwt(config: ApnsConfig, nowSeconds = Math.floor(Date.now() / 1000)): string {
  if (
    cachedJwt &&
    cachedJwt.keyId === config.keyId &&
    cachedJwt.teamId === config.teamId &&
    nowSeconds - cachedJwt.issuedAt < JWT_LIFETIME_SECONDS &&
    nowSeconds >= cachedJwt.issuedAt
  ) {
    return cachedJwt.jwt;
  }
  const header = Buffer.from(JSON.stringify({ alg: "ES256", kid: config.keyId })).toString(
    "base64url",
  );
  const claims = Buffer.from(JSON.stringify({ iss: config.teamId, iat: nowSeconds })).toString(
    "base64url",
  );
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), {
    key: config.privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  const jwt = `${header}.${claims}.${signature}`;
  cachedJwt = { keyId: config.keyId, teamId: config.teamId, issuedAt: nowSeconds, jwt };
  return jwt;
}

/** What iOS shows, plus the page to open when the notification is tapped. */
export function apnsPayload(message: PushMessage): string {
  return JSON.stringify({
    aps: {
      alert: { title: message.title, body: message.body },
      sound: "default",
      // A badge on the icon until the app is opened (AppDelegate.swift).
      badge: 1,
      // Notifications about the same thing are grouped together.
      "thread-id": message.tag,
    },
    url: message.url,
    tag: message.tag,
  });
}

/**
 * - "sent": Apple accepted the notification
 * - "gone": the token will never work again (app removed, notifications
 *   turned off); forget it
 * - "wrong-environment": the token belongs to the other environment
 * - "failed": anything else (bad key, network, Apple down)
 */
export type ApnsOutcome = "sent" | "gone" | "wrong-environment" | "failed";

export interface ApnsResponse {
  status: number;
  reason?: string;
}

export function apnsOutcome(response: ApnsResponse): ApnsOutcome {
  if (response.status === 200) return "sent";
  if (response.status === 410) return "gone"; // Unregistered, ExpiredToken
  if (response.reason === "BadDeviceToken") return "wrong-environment";
  if (response.reason === "DeviceTokenNotForTopic") return "gone"; // another app's token
  return "failed";
}

const REQUEST_TIMEOUT_MS = 10_000;
/** How long Apple keeps trying to reach a device that is offline. */
const EXPIRATION_SECONDS = 7 * 24 * 60 * 60;
// apns-collapse-id is limited to 64 bytes.
const COLLAPSE_ID_PATTERN = /^[\x20-\x7e]{1,64}$/;

function request(
  session: ClientHttp2Session,
  headers: Record<string, string>,
  body: string,
): Promise<ApnsResponse> {
  return new Promise((resolve, reject) => {
    const stream = session.request(headers);
    let status = 0;
    let data = "";
    stream.setEncoding("utf8");
    stream.on("response", (responseHeaders) => {
      status = Number(responseHeaders[":status"]);
    });
    stream.on("data", (chunk: string) => {
      data += chunk;
    });
    stream.on("end", () => {
      let reason: string | undefined;
      try {
        reason = data ? (JSON.parse(data) as { reason?: string }).reason : undefined;
      } catch {
        reason = data || undefined;
      }
      resolve({ status, reason });
    });
    stream.on("error", reject);
    stream.setTimeout(REQUEST_TIMEOUT_MS, () => {
      stream.close(constants.NGHTTP2_CANCEL);
      reject(new Error("APNs request timed out"));
    });
    stream.end(body);
  });
}

/**
 * Sends notifications to Apple over HTTP/2, one connection per environment,
 * reused for every device. Call `close()` when done.
 */
export class ApnsClient {
  private readonly config: ApnsConfig;
  private readonly origins: Record<ApnsEnvironment, string>;
  private readonly sessions = new Map<ApnsEnvironment, ClientHttp2Session>();

  /** `origins`: where each environment is reached; tests use a local server. */
  constructor(config: ApnsConfig, origins: Record<ApnsEnvironment, string> = APNS_ORIGINS) {
    this.config = config;
    this.origins = origins;
  }

  private session(environment: ApnsEnvironment): ClientHttp2Session {
    let session = this.sessions.get(environment);
    if (!session || session.closed || session.destroyed) {
      session = connect(this.origins[environment]);
      // Connection errors also reach the request that was waiting on it.
      session.on("error", () => {});
      this.sessions.set(environment, session);
    }
    return session;
  }

  async send(
    token: string,
    message: PushMessage,
    environment: ApnsEnvironment,
  ): Promise<ApnsOutcome> {
    const headers: Record<string, string> = {
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${apnsJwt(this.config)}`,
      "apns-topic": this.config.bundleId,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + EXPIRATION_SECONDS),
      "content-type": "application/json",
    };
    if (COLLAPSE_ID_PATTERN.test(message.tag)) {
      // A newer notification about the same thing replaces the older one.
      headers["apns-collapse-id"] = message.tag;
    }
    try {
      const response = await request(this.session(environment), headers, apnsPayload(message));
      const outcome = apnsOutcome(response);
      if (outcome === "failed") {
        console.error(
          `[push] Apple refused a notification (${response.status}):`,
          response.reason ?? "no reason given",
        );
      }
      return outcome;
    } catch (error) {
      console.error("[push] could not reach Apple:", error);
      return "failed";
    }
  }

  close(): void {
    for (const session of this.sessions.values()) session.close();
    this.sessions.clear();
  }
}
