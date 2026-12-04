import { neon } from "@neondatabase/serverless";
import { authorize, getRequestRole } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { ensurePushSchema } from "../lib/push";
import { requireString } from "../lib/validate";

export default async (req: Request) =>
  handle("push-subscriptions", async () => {
    // Thomas can see how many devices get notifications; anyone in the
    // family can turn them on or off for their own device.
    const denied = await authorize(
      req,
      req.method === "GET" ? "admin" : "family",
    );
    if (denied) return denied;

    const sql = neon(process.env.DATABASE_URL!);
    await ensurePushSchema(sql);

    if (req.method === "GET") {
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
    // The device gets the role of the session that registers it, so Thomas's
    // phone hears about new submissions and his nephew's about reviews.
    if (req.method === "POST") {
      const body = await readJson(req);
      const endpoint = requireString(body.endpoint, "endpoint", 2_000);
      const keys = (body.keys ?? {}) as Record<string, unknown>;
      const p256dh = requireString(keys.p256dh, "keys.p256dh", 500);
      const auth = requireString(keys.auth, "keys.auth", 500);

      if (!endpoint.startsWith("https://")) {
        return errorResponse(400, "endpoint must be an https URL");
      }

      const role = (await getRequestRole(req)) === "admin" ? "admin" : "kid";
      const result = await sql`
        INSERT INTO push_subscriptions (endpoint, p256dh, auth, role)
        VALUES (${endpoint}, ${p256dh}, ${auth}, ${role})
        ON CONFLICT (endpoint)
        DO UPDATE SET p256dh = ${p256dh}, auth = ${auth}, role = ${role}
        RETURNING id
      `;
      return json({ success: true, id: result[0].id, role }, 201);
    }

    // DELETE - Unsubscribe
    if (req.method === "DELETE") {
      const body = await readJson(req);
      const endpoint = requireString(body.endpoint, "endpoint", 2_000);
      await sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint}`;
      return json({ success: true });
    }

    return errorResponse(405, "Method not allowed");
  });
