import { db } from "../lib/db";
import { authorize } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import { currentMission, missionProgress } from "../lib/missions";
import { ensureSchema } from "../lib/schema";
import { newMissionMessage, notify, type PushResult } from "../lib/push";
import {
  idList,
  oneOf,
  optionalMediaUrl,
  optionalString,
  requireBoolean,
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

type Sql = ReturnType<typeof db>;

/**
 * Tells the nephew about `mission` when Thomas asked to and it is the one
 * he will see next.
 */
async function announce(
  sql: Sql,
  mission: Record<string, unknown>,
  notifyKid: unknown,
): Promise<{ is_current: boolean; notification: PushResult | null }> {
  const isCurrent = (await currentMission(sql))?.id === mission.id;
  const notification =
    notifyKid === true && isCurrent
      ? await notify(
          sql,
          "kid",
          newMissionMessage({
            id: mission.id as number,
            title: mission.title as string,
          }),
        )
      : null;
  return { is_current: isCurrent, notification };
}

export default async (req: Request) =>
  handle("missions", async () => {
    // Reading missions is for the family; changing them, and the list
    // with the drafts (?drafts=true), are for Thomas.
    const url = new URL(req.url);
    const withDrafts = url.searchParams.get("drafts") === "true";
    const denied = await authorize(
      req,
      req.method === "GET" && !withDrafts ? "family" : "admin",
    );
    if (denied) return denied;

    const sql = db();
    await ensureSchema(sql);

    if (req.method === "GET") {
      const id = url.searchParams.get("id");

      if (id) {
        const missionId = requireId(id);
        const missions =
          await sql`SELECT * FROM missions WHERE id = ${missionId}`;
        // Drafts are Thomas's until he publishes them.
        if (
          missions.length === 0 ||
          (missions[0].is_draft && (await authorize(req, "admin")))
        ) {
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

      if (url.searchParams.get("progress") === "true") {
        return json(await missionProgress(sql));
      }

      // In Thomas's order.
      const missions = await sql`
        SELECT * FROM missions
        WHERE ${withDrafts}::boolean OR NOT is_draft
        ORDER BY position ASC NULLS LAST, created_at ASC, id ASC
      `;
      const submissions =
        await sql`SELECT * FROM submissions ORDER BY submitted_at DESC`;
      const current = await currentMission(sql);
      return json(
        missions.map((mission) => ({
          ...mission,
          is_current: mission.id === current?.id,
          submissions: submissions.filter((s) => s.mission_id === mission.id),
        })),
      );
    }

    if (req.method === "POST") {
      const body = await readJson(req);
      const m = Object.fromEntries(
        FIELD_NAMES.map((field) => [field, FIELDS[field](body[field])]),
      ) as { [F in Field]: ReturnType<(typeof FIELDS)[F]> };
      const isDraft =
        body.is_draft === undefined
          ? false
          : requireBoolean(body.is_draft, "is_draft");

      // New missions join the end of the queue.
      const result = await sql`
        INSERT INTO missions (title, story, objective, constraints, success_criteria, difficulty, banner_image_url, setup_image_url, hint1, hint2, is_draft, position)
        VALUES (${m.title}, ${m.story}, ${m.objective}, ${m.constraints}, ${m.success_criteria}, ${m.difficulty}, ${m.banner_image_url}, ${m.setup_image_url}, ${m.hint1}, ${m.hint2}, ${isDraft}, (SELECT COALESCE(MAX(position), 0) + 1 FROM missions))
        RETURNING *
      `;
      const mission = result[0];

      // A new mission only reaches the nephew once the ones before it are
      // done, so only tell him now if it is the one he will see.
      return json(
        { ...mission, ...(await announce(sql, mission, body.notify_kid)) },
        201,
      );
    }

    if (req.method === "PATCH") {
      const body = await readJson(req);
      const id = requireId(body.id);

      // Only the fields present in the body are updated.
      const updates: [string, unknown][] = FIELD_NAMES.filter(
        (field) => body[field] !== undefined,
      ).map((field) => [field, FIELDS[field](body[field])]);
      if (body.is_draft !== undefined) {
        updates.push(["is_draft", requireBoolean(body.is_draft, "is_draft")]);
      }
      if (updates.length === 0) {
        return errorResponse(400, "No valid fields to update");
      }

      const before = await sql`SELECT is_draft FROM missions WHERE id = ${id}`;
      if (before.length === 0) {
        return errorResponse(404, "Mission not found");
      }
      const setClause = updates
        .map(([field], index) => `${field} = $${index + 1}`)
        .join(", ");
      const result = await sql.query(
        `UPDATE missions SET ${setClause} WHERE id = $${updates.length + 1} RETURNING *`,
        [...updates.map(([, value]) => value), id],
      );
      if (result.length === 0) {
        return errorResponse(404, "Mission not found");
      }
      const mission = result[0];

      // Publishing a draft is like creating the mission for the nephew.
      const published = before[0].is_draft && !mission.is_draft;
      return json({
        ...mission,
        ...(await announce(sql, mission, published && body.notify_kid)),
      });
    }

    // PUT - Put the missions in a new order: { order: [ids...] }, every
    // mission exactly once.
    if (req.method === "PUT") {
      const body = await readJson(req);
      const order = idList(body.order, "order");
      const existing = await sql`SELECT id FROM missions`;
      const known = new Set(existing.map((row) => row.id as number));
      if (order.length !== known.size || order.some((id) => !known.has(id))) {
        return errorResponse(
          409,
          "The missions changed in the meantime: reload and try again",
        );
      }
      await sql`
        UPDATE missions AS m
        SET position = placed.position
        FROM unnest(${order}::int[]) WITH ORDINALITY AS placed(id, position)
        WHERE m.id = placed.id
      `;
      return json({ success: true });
    }

    if (req.method === "DELETE") {
      const body = await readJson(req);
      const id = requireId(body.id);
      await sql`DELETE FROM missions WHERE id = ${id}`;
      return json({ success: true });
    }

    return errorResponse(405, "Method not allowed");
  });
