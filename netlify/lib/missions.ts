import type { NeonQueryFunction } from "@neondatabase/serverless";
import { ensureSchema } from "./schema";

type Sql = NeonQueryFunction<false, false>;

/**
 * The mission the nephew is working on: the first one, in Thomas's order,
 * that is not a draft and has no approved submission. Missions added while
 * he is busy wait their turn.
 */
export async function currentMission(
  sql: Sql,
): Promise<Record<string, unknown> | null> {
  await ensureSchema(sql);
  const missions = await sql`
    SELECT m.* FROM missions m
    WHERE NOT m.is_draft
      AND NOT EXISTS (
        SELECT 1 FROM submissions s
        WHERE s.mission_id = m.id AND s.status = 'approved'
      )
    ORDER BY m.position ASC NULLS LAST, m.created_at ASC, m.id ASC
    LIMIT 1
  `;
  return missions[0] ?? null;
}
