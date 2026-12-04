/**
 * A stand-in for the `sql` function that neon() returns, backed by a plain
 * Postgres server through node-postgres, so the functions can be tested
 * against a real database. Both drivers send the same parameters and parse
 * the same column types.
 */
import pg from "pg";

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

let pool: pg.Pool | null = null;

function getPool(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: TEST_DATABASE_URL, max: 4 });
  return pool;
}

export async function query(text: string, params: unknown[] = []) {
  return (await getPool().query(text, params)).rows;
}

export function pgSql() {
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) =>
    query(
      strings.reduce((text, part, i) => `${text}$${i}${part}`),
      values,
    );
  sql.query = (text: string, params: unknown[] = []) => query(text, params);
  return sql;
}

export async function closePool() {
  await pool?.end();
  pool = null;
}
