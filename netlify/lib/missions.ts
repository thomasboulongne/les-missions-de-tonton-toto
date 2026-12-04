import type { NeonQueryFunction } from "@neondatabase/serverless";

type Sql = NeonQueryFunction<false, false>;

/**
 * The mission the nephew is working on: the oldest one without an approved
 * submission. Missions created while he is busy wait their turn.
 */
export async function currentMission(
  sql: Sql,
): Promise<Record<string, unknown> | null> {
  const missions = await sql`
    SELECT m.* FROM missions m
    WHERE NOT EXISTS (
      SELECT 1 FROM submissions s
      WHERE s.mission_id = m.id AND s.status = 'approved'
    )
    ORDER BY m.created_at ASC, m.id ASC
    LIMIT 1
  `;
  return missions[0] ?? null;
}
