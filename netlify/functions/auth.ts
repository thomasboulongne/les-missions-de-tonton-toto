import type { Context } from "@netlify/functions";
import {
  checkCredential,
  clearFailedAttempts,
  clearSessionCookie,
  createSessionToken,
  getRequestRole,
  isLockedOut,
  loadAuthConfig,
  normalizeFamilyCode,
  recordFailedAttempt,
  sessionCookie,
  adminPassword,
  familyCode,
} from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { oneOf } from "../lib/validate";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET    -> who am I? { role, familyCodeRequired, adminConfigured }
 * POST   -> { kind: "kid", code } or { kind: "admin", password }
 * DELETE -> log out
 */
export default async (req: Request, context: Context) =>
  handle("auth", async () => {
    if (req.method === "GET") {
      return json(
        {
          role: await getRequestRole(req),
          familyCodeRequired: familyCode() !== undefined,
          adminConfigured: adminPassword() !== undefined,
        },
        200,
        NO_STORE,
      );
    }

    if (req.method === "POST") {
      const body = await readJson(req);
      const kind = oneOf(body.kind, "kind", ["admin", "kid"] as const);

      if (kind === "admin" && !adminPassword()) {
        return errorResponse(503, "ADMIN_PASSWORD is not configured");
      }
      if (kind === "kid" && !familyCode()) {
        return errorResponse(503, "FAMILY_CODE is not configured");
      }

      const ip = context.ip || "unknown";
      if (await isLockedOut(ip)) {
        return errorResponse(429, "Too many attempts, try again later");
      }

      const config = await loadAuthConfig();
      const ok =
        kind === "admin"
          ? checkCredential(config.adminPassword, body.password)
          : checkCredential(config.familyCode, normalizeFamilyCode(body.code));

      if (!ok) {
        await recordFailedAttempt(ip);
        // Slow down guessing a little more.
        await new Promise((resolve) => setTimeout(resolve, 500));
        return errorResponse(401, "Wrong code");
      }

      await clearFailedAttempts(ip);
      const token = createSessionToken(config, kind);
      return json({ role: kind }, 200, {
        ...NO_STORE,
        "Set-Cookie": sessionCookie(token, kind),
      });
    }

    if (req.method === "DELETE") {
      return json({ role: null }, 200, {
        ...NO_STORE,
        "Set-Cookie": clearSessionCookie(),
      });
    }

    return errorResponse(405, "Method not allowed");
  });
