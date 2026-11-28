// Applies every db/*.sql file once, in filename order, and records it.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.ts";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db");

await pool.query(
  `CREATE TABLE IF NOT EXISTS schema_migrations (
     filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`
);
const { rows } = await pool.query<{ filename: string }>("SELECT filename FROM schema_migrations");
const applied = new Set(rows.map((r) => r.filename));

for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
  if (applied.has(file)) continue;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(await readFile(path.join(dir, file), "utf8"));
    await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
    await client.query("COMMIT");
    console.log(`applied ${file}`);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
console.log("database is up to date");
await pool.end();
