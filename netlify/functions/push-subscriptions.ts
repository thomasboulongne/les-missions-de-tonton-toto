import { neon } from "@neondatabase/serverless";
import { authorize } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { requireString } from "../lib/validate";

export default async (req: Request) =>
  handle("push-subscriptions", async () => {
    const denied = await authorize(req, "family");
    if (denied) return denied;

    const sql = neon(process.env.DATABASE_URL!);

    // POST - Subscribe (or refresh the keys of an existing subscription)
    if (req.method === "POST") {
      const body = await readJson(req);
      const endpoint = requireString(body.endpoint, "endpoint", 2_000);
      const keys = (body.keys ?? {}) as Record<string, unknown>;
      const p256dh = requireString(keys.p256dh, "keys.p256dh", 500);
      const auth = requireString(keys.auth, "keys.auth", 500);

      if (!endpoint.startsWith("https://")) {
        return errorResponse(400, "endpoint must be an https URL");
      }

      const result = await sql`
        INSERT INTO push_subscriptions (endpoint, p256dh, auth)
        VALUES (${endpoint}, ${p256dh}, ${auth})
        ON CONFLICT (endpoint)
        DO UPDATE SET p256dh = ${p256dh}, auth = ${auth}
        RETURNING id
      `;
      return json({ success: true, id: result[0].id }, 201);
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
