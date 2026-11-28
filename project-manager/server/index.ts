import express, { type NextFunction, type Request, type Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.ts";

const app = express();
app.use(express.json());

const STATUSES = ["active", "on_hold", "completed"] as const;
const OPEN = "status <> 'completed'";

const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const text = (v: unknown, field: string, required = true) => {
  if (v === undefined && !required) return undefined;
  if (typeof v !== "string" || (required && !v.trim()))
    throw new HttpError(400, `${field} is required`);
  return v.trim();
};

const status = (v: unknown) => {
  if (v === undefined) return undefined;
  if (!STATUSES.includes(v as any)) throw new HttpError(400, "Invalid status");
  return v as string;
};

const id = (v: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, "Invalid id");
  return n;
};

// ---------- Dashboard summary ----------
app.get("/api/summary", wrap(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      count(*) FILTER (WHERE ${OPEN})::int              AS open,
      count(*) FILTER (WHERE status = 'active')::int    AS active,
      count(*) FILTER (WHERE status = 'on_hold')::int   AS on_hold,
      count(*) FILTER (WHERE status = 'completed')::int AS completed,
      count(*)::int                                      AS total
    FROM projects`);
  res.json(rows[0]);
}));

// ---------- Folders ----------
app.get("/api/folders", wrap(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT f.*,
      count(p.id) FILTER (WHERE p.${OPEN})::int AS open_count,
      count(p.id)::int AS total_count
    FROM folders f LEFT JOIN projects p ON p.folder_id = f.id
    GROUP BY f.id ORDER BY f.sort_order, f.name`);
  res.json(rows);
}));

app.post("/api/folders", wrap(async (req, res) => {
  const name = text(req.body.name, "name");
  const color = typeof req.body.color === "string" ? req.body.color : "#6366f1";
  try {
    const { rows } = await pool.query(
      `INSERT INTO folders (name, color, sort_order)
       VALUES ($1, $2, (SELECT coalesce(max(sort_order), 0) + 1 FROM folders))
       RETURNING *, 0 AS open_count, 0 AS total_count`,
      [name, color]
    );
    res.status(201).json(rows[0]);
  } catch (e: any) {
    if (e.code === "23505") throw new HttpError(409, "A folder with that name already exists");
    throw e;
  }
}));

app.patch("/api/folders/:id", wrap(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE folders SET name = coalesce($2, name), color = coalesce($3, color)
     WHERE id = $1 RETURNING *`,
    [id(req.params.id), text(req.body.name, "name", false) ?? null, req.body.color ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Folder not found");
  res.json(rows[0]);
}));

app.delete("/api/folders/:id", wrap(async (req, res) => {
  const folderId = id(req.params.id);
  const { rows } = await pool.query(
    "SELECT count(*)::int AS n FROM projects WHERE folder_id = $1", [folderId]);
  if (rows[0].n > 0) throw new HttpError(409, "Move or delete this folder's projects first");
  await pool.query("DELETE FROM folders WHERE id = $1", [folderId]);
  res.status(204).end();
}));

// ---------- Projects ----------
app.get("/api/projects", wrap(async (req, res) => {
  const where: string[] = [];
  const params: unknown[] = [];
  if (req.query.folder) {
    params.push(id(String(req.query.folder)));
    where.push(`p.folder_id = $${params.length}`);
  }
  if (req.query.status === "open") where.push(`p.${OPEN}`);
  else if (STATUSES.includes(req.query.status as any)) {
    params.push(req.query.status);
    where.push(`p.status = $${params.length}`);
  }
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    params.push(`%${req.query.q.trim()}%`);
    where.push(`(p.name ILIKE $${params.length} OR p.description ILIKE $${params.length})`);
  }
  const { rows } = await pool.query(
    `SELECT p.*, f.name AS folder_name, f.color AS folder_color
     FROM projects p JOIN folders f ON f.id = p.folder_id
     ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY (p.status = 'completed'), p.updated_at DESC`,
    params
  );
  res.json(rows);
}));

app.post("/api/projects", wrap(async (req, res) => {
  const name = text(req.body.name, "name");
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  const folderId = id(String(req.body.folder_id));
  try {
    const { rows } = await pool.query(
      `INSERT INTO projects (folder_id, name, description, status)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [folderId, name, description, status(req.body.status) ?? "active"]
    );
    res.status(201).json(rows[0]);
  } catch (e: any) {
    if (e.code === "23503") throw new HttpError(400, "That folder does not exist");
    throw e;
  }
}));

app.patch("/api/projects/:id", wrap(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE projects SET
       name = coalesce($2, name),
       description = coalesce($3, description),
       status = coalesce($4, status),
       folder_id = coalesce($5, folder_id),
       updated_at = now()
     WHERE id = $1 RETURNING *`,
    [
      id(req.params.id),
      text(req.body.name, "name", false) ?? null,
      typeof req.body.description === "string" ? req.body.description.trim() : null,
      status(req.body.status) ?? null,
      req.body.folder_id ? id(String(req.body.folder_id)) : null,
    ]
  );
  if (!rows[0]) throw new HttpError(404, "Project not found");
  res.json(rows[0]);
}));

app.delete("/api/projects/:id", wrap(async (req, res) => {
  await pool.query("DELETE FROM projects WHERE id = $1", [id(req.params.id)]);
  res.status(204).end();
}));

// ---------- Production: serve the built front end ----------
if (process.env.NODE_ENV === "production") {
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
  app.use(express.static(dist));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const code = err instanceof HttpError ? err.status : 500;
  if (code === 500) console.error(err);
  res.status(code).json({ error: code === 500 ? "Something went wrong" : err.message });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
