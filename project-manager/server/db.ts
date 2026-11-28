import "dotenv/config";
import pg from "pg";

export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ?? "postgres://pm:pm@localhost:5432/project_manager",
});
