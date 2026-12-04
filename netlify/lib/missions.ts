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

export type MissionState = "done" | "current" | "upcoming";

export interface ProgressStep {
  id: number;
  state: MissionState;
  /** Null for the missions he hasn't reached, so nothing is spoiled. */
  title: string | null;
}

/**
 * Where the nephew is: every published mission in Thomas's order, done
 * (approved), current, or still to come.
 */
export async function missionProgress(sql: Sql): Promise<ProgressStep[]> {
  await ensureSchema(sql);
  const missions = await sql`
    SELECT
      m.id,
      m.title,
      EXISTS (
        SELECT 1 FROM submissions s
        WHERE s.mission_id = m.id AND s.status = 'approved'
      ) AS done
    FROM missions m
    WHERE NOT m.is_draft
    ORDER BY m.position ASC NULLS LAST, m.created_at ASC, m.id ASC
  `;
  // The same mission as currentMission(): the first one not done.
  const currentId = missions.find((mission) => !mission.done)?.id;
  return missions.map((mission) => {
    const state: MissionState = mission.done
      ? "done"
      : mission.id === currentId
        ? "current"
        : "upcoming";
    return {
      id: mission.id,
      state,
      title: state === "upcoming" ? null : mission.title,
    };
  });
}
