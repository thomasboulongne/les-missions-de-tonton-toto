/**
 * Lightweight, optional auth for a two-person family app: no user accounts.
 * Both codes are optional; with neither, the whole app is open to anyone
 * who has the link.
 *
 * - ADMIN_PASSWORD: Thomas's passphrase for /admin and every write that
 *   only he should make (missions, reviews). When it is not set, whoever
 *   can use the kid side can also use admin.
 * - FAMILY_CODE: a code entered once on the nephew's device. It protects
 *   everything the child writes and uploads. When it is not set, the kid
 *   side stays open.
 *
 * Logging in sets a signed, HTTP-only cookie. Changing ADMIN_PASSWORD or
 * FAMILY_CODE signs out every device using the old value.
 *
 * Cookies are signed with SESSION_SECRET when set; otherwise a random
 * secret is generated once and kept in Netlify Blobs.
 */
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { getStore } from "@netlify/blobs";
import { errorResponse } from "./http";

export type Role = "admin" | "kid";

/** "admin": Thomas only. "family": the nephew or Thomas. */
export type Access = "admin" | "family";

export const SESSION_COOKIE = "tt_session";

export const SESSION_MAX_AGE_SECONDS: Record<Role, number> = {
  admin: 90 * 24 * 60 * 60,
  kid: 365 * 24 * 60 * 60,
};

export interface AuthConfig {
  secret: string;
  adminPassword?: string;
  familyCode?: string;
}

// ---------------------------------------------------------------------------
// Credentials

/** Family codes are typed by a child on a tablet: ignore case and spaces. */
export function normalizeFamilyCode(code: unknown): string | undefined {
  if (typeof code !== "string") return undefined;
  const normalized = code.trim().toLowerCase();
  return normalized === "" ? undefined : normalized;
}

export function adminPassword(): string | undefined {
  return process.env.ADMIN_PASSWORD || undefined;
}

export function familyCode(): string | undefined {
  return normalizeFamilyCode(process.env.FAMILY_CODE);
}

function safeEqual(a: string, b: string): boolean {
  // Hash first so the comparison is constant-time whatever the lengths.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkCredential(
  expected: string | undefined,
  given: unknown,
): boolean {
  if (!expected || typeof given !== "string") return false;
  return safeEqual(expected, given);
}

// ---------------------------------------------------------------------------
// Session tokens: base64url(JSON payload) + "." + HMAC-SHA256 signature

function sign(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

/** Ties a session to the credential it was created with. */
function credentialFingerprint(config: AuthConfig, role: Role): string | null {
  const credential =
    role === "admin" ? config.adminPassword : config.familyCode;
  if (!credential) return null;
  return sign(config.secret, `${role}:${credential}`).slice(0, 16);
}

export function createSessionToken(
  config: AuthConfig,
  role: Role,
  nowMs = Date.now(),
): string {
  const k = credentialFingerprint(config, role);
  if (!k) throw new Error(`No credential configured for ${role}`);
  const payload = Buffer.from(
    JSON.stringify({ r: role, iat: Math.floor(nowMs / 1000), k }),
  ).toString("base64url");
  return `${payload}.${sign(config.secret, payload)}`;
}

export function verifySessionToken(
  config: AuthConfig,
  token: string,
  nowMs = Date.now(),
): Role | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!safeEqual(signature, sign(config.secret, payload))) return null;

  let data: { r?: unknown; iat?: unknown; k?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const role = data.r;
  if (role !== "admin" && role !== "kid") return null;
  if (typeof data.iat !== "number") return null;

  const ageSeconds = nowMs / 1000 - data.iat;
  if (ageSeconds < -300 || ageSeconds > SESSION_MAX_AGE_SECONDS[role]) {
    return null;
  }
  if (data.k !== credentialFingerprint(config, role)) return null;
  return role;
}

// ---------------------------------------------------------------------------
// Cookies

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      return part.slice(index + 1).trim();
    }
  }
  return null;
}

export function sessionCookie(token: string, role: Role): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS[role]}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

// ---------------------------------------------------------------------------
// Secret and config

let cachedSecret: string | undefined;

async function getSessionSecret(): Promise<string> {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (cachedSecret) return cachedSecret;

  const store = getStore({ name: "auth", consistency: "strong" });
  let secret: string | null = await store.get("session-secret", {
    type: "text",
  });
  if (!secret) {
    const candidate = randomBytes(32).toString("hex");
    // onlyIfNew: if two cold starts race, both end up with the same secret.
    const { modified } = await store.set("session-secret", candidate, {
      onlyIfNew: true,
    });
    secret = modified
      ? candidate
      : await store.get("session-secret", { type: "text" });
  }
  if (!secret) throw new Error("Could not load the session secret");
  cachedSecret = secret;
  return secret;
}

export async function loadAuthConfig(): Promise<AuthConfig> {
  return {
    secret: await getSessionSecret(),
    adminPassword: adminPassword(),
    familyCode: familyCode(),
  };
}

/** The role of the caller, from their session cookie. */
export async function getRequestRole(req: Request): Promise<Role | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  return verifySessionToken(await loadAuthConfig(), token);
}

/**
 * Returns a 401 response when the caller may not access the endpoint, or
 * null when they may.
 */
export async function authorize(
  req: Request,
  access: Access,
): Promise<Response | null> {
  const role = await getRequestRole(req);
  if (role === "admin") return null;
  if (access === "admin" && adminPassword() !== undefined) {
    return errorResponse(401, "Admin login required");
  }
  // Without an admin password, admin is as open as the kid side.
  if (role === "kid" || familyCode() === undefined) return null;
  return errorResponse(401, "Family code required");
}

// ---------------------------------------------------------------------------
// Login rate limiting: 10 failed attempts per IP per 15 minutes

const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;

interface AttemptRecord {
  failures: number;
  windowStart: number;
}

function attemptKey(ip: string): string {
  // Don't store raw IP addresses.
  return createHash("sha256").update(ip).digest("hex");
}

function attemptsStore() {
  return getStore({ name: "auth-attempts", consistency: "strong" });
}

async function readAttempts(ip: string): Promise<AttemptRecord | null> {
  const record = (await attemptsStore().get(attemptKey(ip), {
    type: "json",
  })) as AttemptRecord | null;
  if (!record || Date.now() - record.windowStart > ATTEMPT_WINDOW_MS) {
    return null;
  }
  return record;
}

// The limiter fails open: if Blobs is unavailable, logins still work.

export async function isLockedOut(ip: string): Promise<boolean> {
  try {
    const record = await readAttempts(ip);
    return (record?.failures ?? 0) >= MAX_FAILED_ATTEMPTS;
  } catch (error) {
    console.error("[auth] rate limit read failed", error);
    return false;
  }
}

export async function recordFailedAttempt(ip: string): Promise<void> {
  try {
    const record = (await readAttempts(ip)) ?? {
      failures: 0,
      windowStart: Date.now(),
    };
    record.failures += 1;
    await attemptsStore().setJSON(attemptKey(ip), record);
  } catch (error) {
    console.error("[auth] rate limit write failed", error);
  }
}

export async function clearFailedAttempts(ip: string): Promise<void> {
  try {
    await attemptsStore().delete(attemptKey(ip));
  } catch (error) {
    console.error("[auth] rate limit clear failed", error);
  }
}
