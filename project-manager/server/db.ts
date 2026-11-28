import "dotenv/config";
import pg from "pg";

// Return DATE columns as plain "YYYY-MM-DD" strings instead of shifting them into a JS Date.
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ?? "postgres://pm:pm@localhost:5432/project_manager",
});

export type Queryable = Pick<pg.PoolClient, "query">;

/** Run fn inside a transaction on one connection. */
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

/** Record something that happened, for the activity feed and weekly reports. */
export function log(db: Queryable, projectId: number, message: string, taskId: number | null = null) {
  return db.query("INSERT INTO activity (project_id, task_id, message) VALUES ($1, $2, $3)", [
    projectId,
    taskId,
    message,
  ]);
}
