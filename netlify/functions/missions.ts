import { neon } from "@neondatabase/serverless";
import { authorize } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { currentMission } from "../lib/missions";
import { newMissionMessage, notify, type PushResult } from "../lib/push";
import {
  oneOf,
  optionalMediaUrl,
  optionalString,
  requireId,
  requireString,
  stringArray,
} from "../lib/validate";

const DIFFICULTIES = ["easy", "tricky", "expert"] as const;

// Validators for each editable column. Optional columns accept null to
// clear them.
const FIELDS = {
  title: (v: unknown) => requireString(v, "title", 255),
  story: (v: unknown) => requireString(v, "story"),
  objective: (v: unknown) => requireString(v, "objective"),
  constraints: (v: unknown) => stringArray(v, "constraints"),
  success_criteria: (v: unknown) => stringArray(v, "success_criteria"),
  difficulty: (v: unknown) => oneOf(v, "difficulty", DIFFICULTIES),
  banner_image_url: (v: unknown) => optionalMediaUrl(v, "banner_image_url"),
  setup_image_url: (v: unknown) => optionalMediaUrl(v, "setup_image_url"),
  hint1: (v: unknown) => optionalString(v, "hint1"),
  hint2: (v: unknown) => optionalString(v, "hint2"),
} as const;

type Field = keyof typeof FIELDS;
const FIELD_NAMES = Object.keys(FIELDS) as Field[];

export default async (req: Request) =>
  handle("missions", async () => {
    // Reading missions is for the family; changing them is for Thomas.
    const denied = await authorize(
      req,
      req.method === "GET" ? "family" : "admin",
    );
    if (denied) return denied;

    const sql = neon(process.env.DATABASE_URL!);
    const url = new URL(req.url);

    if (req.method === "GET") {
      const id = url.searchParams.get("id");

      if (id) {
        const missionId = requireId(id);
        const missions =
          await sql`SELECT * FROM missions WHERE id = ${missionId}`;
        if (missions.length === 0) {
          return errorResponse(404, "Mission not found");
        }
        const submissions = await sql`
          SELECT * FROM submissions
          WHERE mission_id = ${missionId}
          ORDER BY submitted_at DESC
        `;
        return json({ ...missions[0], submissions });
      }

      if (url.searchParams.get("current") === "true") {
        return json(await currentMission(sql));
      }

      const missions =
        await sql`SELECT * FROM missions ORDER BY created_at DESC`;
      const submissions =
        await sql`SELECT * FROM submissions ORDER BY submitted_at DESC`;
      return json(
        missions.map((mission) => ({
          ...mission,
          submissions: submissions.filter((s) => s.mission_id === mission.id),
        })),
      );
    }

    if (req.method === "POST") {
      const body = await readJson(req);
      const m = Object.fromEntries(
        FIELD_NAMES.map((field) => [field, FIELDS[field](body[field])]),
      ) as { [F in Field]: ReturnType<(typeof FIELDS)[F]> };

      const result = await sql`
        INSERT INTO missions (title, story, objective, constraints, success_criteria, difficulty, banner_image_url, setup_image_url, hint1, hint2)
        VALUES (${m.title}, ${m.story}, ${m.objective}, ${m.constraints}, ${m.success_criteria}, ${m.difficulty}, ${m.banner_image_url}, ${m.setup_image_url}, ${m.hint1}, ${m.hint2})
        RETURNING *
      `;
      const mission = result[0];

      // A new mission only reaches the nephew once the ones before it are
      // done, so only tell him now if it is the one he will see.
      const isCurrent = (await currentMission(sql))?.id === mission.id;
      let notification: PushResult | null = null;
      if (body.notify_kid === true && isCurrent) {
        notification = await notify(
          sql,
          "kid",
          newMissionMessage({ id: mission.id, title: mission.title }),
        );
      }
      return json({ ...mission, is_current: isCurrent, notification }, 201);
    }

    if (req.method === "PATCH") {
      const body = await readJson(req);
      const id = requireId(body.id);

      // Only the fields present in the body are updated.
      const updates = FIELD_NAMES.filter((field) => body[field] !== undefined);
      if (updates.length === 0) {
        return errorResponse(400, "No valid fields to update");
      }
      const values = updates.map((field) => FIELDS[field](body[field]));
      const setClause = updates
        .map((field, index) => `${field} = $${index + 1}`)
        .join(", ");

      const result = await sql.query(
        `UPDATE missions SET ${setClause} WHERE id = $${updates.length + 1} RETURNING *`,
        [...values, id],
      );
      if (result.length === 0) {
        return errorResponse(404, "Mission not found");
      }
      return json(result[0]);
    }

    if (req.method === "DELETE") {
      const body = await readJson(req);
      const id = requireId(body.id);
      await sql`DELETE FROM missions WHERE id = ${id}`;
      return json({ success: true });
    }

    return errorResponse(405, "Method not allowed");
  });
