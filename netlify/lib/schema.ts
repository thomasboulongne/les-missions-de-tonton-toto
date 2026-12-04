import type { NeonQueryFunction } from "@neondatabase/serverless";

type Sql = NeonQueryFunction<false, false>;

let ready: Promise<void> | null = null;

/**
 * Columns added after the first version of the app. A database created
 * from an older db/schema.sql gets them the first time a function needs
 * them, so nothing has to be run by hand. The check runs once per function
 * instance; every step is safe to run twice.
 */
export function ensureSchema(sql: Sql): Promise<void> {
  ready ??= migrate(sql).catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

async function migrate(sql: Sql): Promise<void> {
  const columns = await sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'missions'
      AND column_name IN ('position', 'is_draft')
  `;
  const has = (name: string) =>
    columns.some((column) => column.column_name === name);

  if (!has("position")) {
    await sql`ALTER TABLE missions ADD COLUMN IF NOT EXISTS position INTEGER`;
  }
  if (!has("is_draft")) {
    await sql`
      ALTER TABLE missions
      ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT FALSE
    `;
  }

  // Missions without a place in the order (all of them the first time) go
  // to the end, in the order they were created: the order the nephew has
  // always had.
  await sql`
    UPDATE missions AS m
    SET position = placed.base + placed.rank
    FROM (
      SELECT
        id,
        ROW_NUMBER() OVER (ORDER BY created_at, id) AS rank,
        (SELECT COALESCE(MAX(position), 0) FROM missions) AS base
      FROM missions
      WHERE position IS NULL
    ) AS placed
    WHERE m.id = placed.id
  `;
}
