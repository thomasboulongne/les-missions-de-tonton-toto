import { db } from "../lib/db";
import { authorize, getRequestRole } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { ensurePushSchema } from "../lib/push";
import { oneOf, optionalString, requireString } from "../lib/validate";

const ROLES = ["kid", "admin"] as const;

async function database() {
  const sql = db();
  await ensurePushSchema(sql);
  return sql;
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
        SELECT role, COUNT(*)::int AS devices
        FROM push_subscriptions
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

    // POST - Subscribe (or refresh the keys of an existing subscription).
    //
    // `role` says whose notifications the device wants: "admin" for
    // Thomas's (new submissions), "kid" for his nephew's (reviews, new
    // missions). Without it, a device keeps the role it already has, and a
    // new one takes the role of the subscription it replaces
    // (`previous_endpoint`, sent by the service worker when the browser
    // renews a subscription; only that device knows it), or else that of
    // the session.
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

      const sessionRole =
        (await getRequestRole(req)) === "admin" ? "admin" : "kid";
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

    // DELETE - Unsubscribe
    if (req.method === "DELETE") {
      const body = await readJson(req);
      const endpoint = requireString(body.endpoint, "endpoint", 2_000);
      const sql = await database();
      await sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint}`;
      return json({ success: true });
    }

    return errorResponse(405, "Method not allowed");
  });
