import { db } from "../lib/db";
import { authorize, getRequestRole } from "../lib/auth";
import {
  BadRequestError,
  errorResponse,
  handle,
  json,
  readJson,
} from "../lib/http";
import { ensurePushSchema } from "../lib/push";
import { oneOf, optionalString, requireString } from "../lib/validate";

const ROLES = ["kid", "admin"] as const;
const PLATFORMS = ["ios", "android"] as const;

// APNs tokens are hex, FCM tokens letters, digits and a few separators.
const APP_TOKEN = /^[A-Za-z0-9_:.-]+$/;

async function database() {
  const sql = db();
  await ensurePushSchema(sql);
  return sql;
}

function appToken(value: unknown, field: string): string {
  const token = requireString(value, field, 1_000);
  if (!APP_TOKEN.test(token)) {
    throw new BadRequestError(`${field} is not a valid push token`);
  }
  return token;
}

export default async (req: Request) =>
  handle("push-subscriptions", async () => {
    // Thomas can see how many devices get notifications; anyone in the
    // family can turn them on or off for their own device.
    const denied = await authorize(
      req,
      req.method === "GET" ? "admin" : "family",
    );
    if (denied) return denied;

    if (req.method === "GET") {
      const sql = await database();
      const rows = await sql`
        SELECT role, COUNT(*)::int AS devices FROM (
          SELECT role FROM push_subscriptions
          UNION ALL
          SELECT role FROM native_push_tokens
        ) AS everything
        GROUP BY role
      `;
      const devices = { kid: 0, admin: 0 };
      for (const row of rows) {
        if (row.role === "kid" || row.role === "admin") {
          devices[row.role as "kid" | "admin"] = row.devices;
        }
      }
      return json(devices, 200, { "Cache-Control": "no-store" });
    }

    // POST - Register a device (or refresh an existing one).
    //
    // Browsers send their Web Push subscription ({ endpoint, keys }); the
    // Android and iOS apps send { platform, token }.
    //
    // `role` says whose notifications the device wants: "admin" for
    // Thomas's (new submissions), "kid" for his nephew's (reviews, new
    // missions). Without it, a device keeps the role it already has, and a
    // new one takes the role of the registration it replaces
    // (`previous_endpoint` or `previous_token`, sent when the browser or the
    // app gets a new one; only that device knows it), or else that of the
    // session.
    if (req.method === "POST") {
      const body = await readJson(req);
      const requested =
        body.role === undefined || body.role === null
          ? null
          : oneOf(body.role, "role", ROLES);
      if (requested === "admin") {
        const notAdmin = await authorize(req, "admin");
        if (notAdmin) return notAdmin;
      }
      const sessionRole =
        (await getRequestRole(req)) === "admin" ? "admin" : "kid";

      if (body.platform !== undefined) {
        const platform = oneOf(body.platform, "platform", PLATFORMS);
        const token = appToken(body.token, "token");
        const previous =
          body.previous_token === undefined || body.previous_token === null
            ? null
            : appToken(body.previous_token, "previous_token");

        const sql = await database();
        const [saved] = await sql`
          INSERT INTO native_push_tokens (token, platform, role)
          VALUES (
            ${token},
            ${platform},
            COALESCE(
              ${requested}::varchar,
              (SELECT role FROM native_push_tokens WHERE token = ${previous}::text),
              ${sessionRole}::varchar
            )
          )
          ON CONFLICT (token)
          DO UPDATE SET
            platform = EXCLUDED.platform,
            role = COALESCE(${requested}::varchar, native_push_tokens.role)
          RETURNING id, role
        `;
        if (previous && previous !== token) {
          // The app got a new token: the old one can't receive anything.
          await sql`DELETE FROM native_push_tokens WHERE token = ${previous}`;
        }
        return json({ success: true, id: saved.id, role: saved.role }, 201);
      }

      const endpoint = requireString(body.endpoint, "endpoint", 2_000);
      const keys = (body.keys ?? {}) as Record<string, unknown>;
      const p256dh = requireString(keys.p256dh, "keys.p256dh", 500);
      const auth = requireString(keys.auth, "keys.auth", 500);
      const previous = optionalString(
        body.previous_endpoint,
        "previous_endpoint",
        2_000,
      );

      if (!endpoint.startsWith("https://")) {
        return errorResponse(400, "endpoint must be an https URL");
      }

      const sql = await database();
      const [saved] = await sql`
        INSERT INTO push_subscriptions (endpoint, p256dh, auth, role)
        VALUES (
          ${endpoint},
          ${p256dh},
          ${auth},
          COALESCE(
            ${requested}::varchar,
            (SELECT role FROM push_subscriptions WHERE endpoint = ${previous}::text),
            ${sessionRole}::varchar
          )
        )
        ON CONFLICT (endpoint)
        DO UPDATE SET
          p256dh = EXCLUDED.p256dh,
          auth = EXCLUDED.auth,
          role = COALESCE(${requested}::varchar, push_subscriptions.role)
        RETURNING id, role
      `;
      if (previous && previous !== endpoint) {
        // The browser replaced that subscription: it can't receive anything.
        await sql`DELETE FROM push_subscriptions WHERE endpoint = ${previous}`;
      }
      return json({ success: true, id: saved.id, role: saved.role }, 201);
    }

    // DELETE - Unregister: { endpoint } from a browser, { token } from an app.
    if (req.method === "DELETE") {
      const body = await readJson(req);
      const sql = await database();
      if (body.token !== undefined) {
        const token = requireString(body.token, "token", 1_000);
        await sql`DELETE FROM native_push_tokens WHERE token = ${token}`;
        return json({ success: true });
      }
      const endpoint = requireString(body.endpoint, "endpoint", 2_000);
      await sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint}`;
      return json({ success: true });
    }

    return errorResponse(405, "Method not allowed");
  });
