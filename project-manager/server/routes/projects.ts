import { Router } from "express";
import { log, pool, tx } from "../db.ts";
import { HttpError, id, LABEL, oneOf, optText, PROJECT_STATUSES, text, wrap } from "../util.ts";

export const projects = Router();
const OPEN = "status <> 'completed'";

projects.get("/summary", wrap(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      (SELECT count(*) FROM projects WHERE ${OPEN})::int              AS open,
      (SELECT count(*) FROM projects WHERE status = 'active')::int    AS active,
      (SELECT count(*) FROM projects WHERE status = 'on_hold')::int   AS on_hold,
      (SELECT count(*) FROM projects WHERE status = 'completed')::int AS completed,
      (SELECT count(*) FROM projects)::int                            AS total,
      (SELECT count(*) FROM tasks t JOIN projects p ON p.id = t.project_id
        WHERE t.status <> 'done' AND p.${OPEN})::int                 AS open_tasks,
      (SELECT count(*) FROM tasks t JOIN projects p ON p.id = t.project_id
        WHERE t.status <> 'done' AND p.${OPEN} AND t.due_date < current_date)::int AS overdue_tasks`);
  res.json(rows[0]);
}));

// ---------- Clients ----------
projects.get("/clients", wrap(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT c.*,
      (SELECT count(*) FROM projects p WHERE p.client_id = c.id AND p.${OPEN})::int AS open_count,
      (SELECT count(*) FROM projects p WHERE p.client_id = c.id)::int AS total_count,
      coalesce((SELECT array_agg(f.name ORDER BY f.sort_order) FROM folders f WHERE f.client_id = c.id), '{}')
        AS default_folders
    FROM clients c ORDER BY c.sort_order, c.name`);
  res.json(rows);
}));

const uniqueName = (e: any) => {
  if (e.code === "23505") throw new HttpError(409, "A client with that name already exists");
  throw e;
};

projects.post("/clients", wrap(async (req, res) => {
  const name = text(req.body.name, "Client name");
  const { rows } = await pool
    .query(
      `INSERT INTO clients (name, sort_order)
       VALUES ($1, (SELECT coalesce(max(sort_order), 0) + 1 FROM clients))
       RETURNING *, 0 AS open_count, 0 AS total_count, '{}'::text[] AS default_folders`,
      [name]
    )
    .catch(uniqueName);
  res.status(201).json(rows[0]);
}));

projects.patch("/clients/:id", wrap(async (req, res) => {
  const { rows } = await pool
    .query("UPDATE clients SET name = $2 WHERE id = $1 RETURNING *", [id(req.params.id), text(req.body.name, "Client name")])
    .catch(uniqueName);
  if (!rows[0]) throw new HttpError(404, "Client not found");
  res.json(rows[0]);
}));

projects.delete("/clients/:id", wrap(async (req, res) => {
  const clientId = id(req.params.id);
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM projects WHERE client_id = $1", [clientId]);
  if (rows[0].n > 0)
    throw new HttpError(409, `This client has ${rows[0].n} project${rows[0].n === 1 ? "" : "s"}. Move them to another client first.`);
  await pool.query("DELETE FROM clients WHERE id = $1", [clientId]); // folders defaulting to it are set to none
  res.status(204).end();
}));

// ---------- Folders ----------
projects.get("/folders", wrap(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT f.*,
      count(p.id) FILTER (WHERE p.${OPEN})::int AS open_count,
      count(p.id)::int AS total_count
    FROM folders f LEFT JOIN projects p ON p.folder_id = f.id
    GROUP BY f.id ORDER BY f.sort_order, f.name`);
  res.json(rows);
}));

projects.post("/folders", wrap(async (req, res) => {
  const name = text(req.body.name, "name");
  const color = typeof req.body.color === "string" ? req.body.color : "#6366f1";
  const clientId = req.body.client_id ? id(req.body.client_id, "client") : null;
  try {
    const { rows } = await pool.query(
      `INSERT INTO folders (name, color, client_id, sort_order)
       VALUES ($1, $2, $3, (SELECT coalesce(max(sort_order), 0) + 1 FROM folders))
       RETURNING *, 0 AS open_count, 0 AS total_count`,
      [name, color, clientId]
    );
    res.status(201).json(rows[0]);
  } catch (e: any) {
    if (e.code === "23505") throw new HttpError(409, "A folder with that name already exists");
    throw e;
  }
}));

projects.delete("/folders/:id", wrap(async (req, res) => {
  const folderId = id(req.params.id);
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM projects WHERE folder_id = $1", [folderId]);
  if (rows[0].n > 0) throw new HttpError(409, "Move or delete this folder's projects first");
  await pool.query("DELETE FROM folders WHERE id = $1", [folderId]);
  res.status(204).end();
}));

// ---------- Projects ----------
const PROJECT_SELECT = `
  SELECT p.*, f.name AS folder_name, f.color AS folder_color, c.name AS client_name,
    (SELECT count(*) FROM tasks t WHERE t.project_id = p.id)::int AS task_count,
    (SELECT count(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done')::int AS done_count,
    (SELECT min(t.due_date) FROM tasks t WHERE t.project_id = p.id AND t.status <> 'done') AS next_due
  FROM projects p
  JOIN folders f ON f.id = p.folder_id
  LEFT JOIN clients c ON c.id = p.client_id`;

projects.get("/projects", wrap(async (req, res) => {
  const where: string[] = [];
  const params: unknown[] = [];
  if (req.query.folder) {
    params.push(id(req.query.folder, "folder"));
    where.push(`p.folder_id = $${params.length}`);
  }
  if (req.query.client) {
    params.push(id(req.query.client, "client"));
    where.push(`p.client_id = $${params.length}`);
  }
  if (req.query.status === "open") where.push(`p.${OPEN}`);
  else if (PROJECT_STATUSES.includes(req.query.status as any)) {
    params.push(req.query.status);
    where.push(`p.status = $${params.length}`);
  }
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    params.push(`%${req.query.q.trim()}%`);
    const n = params.length;
    where.push(`(p.name ILIKE $${n} OR p.description ILIKE $${n}
      OR EXISTS (SELECT 1 FROM tasks t WHERE t.project_id = p.id AND t.title ILIKE $${n}))`);
  }
  const { rows } = await pool.query(
    `${PROJECT_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY (p.status = 'completed'), p.updated_at DESC`,
    params
  );
  res.json(rows);
}));

/** One project with its tasks, their hardware, and recent activity. */
projects.get("/projects/:id", wrap(async (req, res) => {
  const projectId = id(req.params.id);
  const { rows } = await pool.query(`${PROJECT_SELECT} WHERE p.id = $1`, [projectId]);
  if (!rows[0]) throw new HttpError(404, "Project not found");
  const tasks = await pool.query(
    `SELECT t.*, coalesce(
       (SELECT json_agg(h ORDER BY h.id) FROM hardware_items h WHERE h.task_id = t.id), '[]') AS hardware
     FROM tasks t WHERE t.project_id = $1
     ORDER BY (t.status = 'done'), t.due_date NULLS LAST, t.id`,
    [projectId]
  );
  const activity = await pool.query(
    `SELECT a.*, t.title AS task_title FROM activity a LEFT JOIN tasks t ON t.id = a.task_id
     WHERE a.project_id = $1 ORDER BY a.created_at DESC, a.id DESC LIMIT 50`,
    [projectId]
  );
  res.json({ ...rows[0], tasks: tasks.rows, activity: activity.rows });
}));

projects.post("/projects", wrap(async (req, res) => {
  const name = text(req.body.name, "Project title");
  const folderId = id(req.body.folder_id, "folder");
  const clientId = req.body.client_id ? id(req.body.client_id, "client") : null;
  try {
    const project = await tx(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO projects (folder_id, client_id, name, description, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [folderId, clientId, name, optText(req.body.description) ?? "",
         oneOf(req.body.status, PROJECT_STATUSES, "status") ?? "active"]
      );
      await log(db, rows[0].id, "Project created");
      return rows[0];
    });
    res.status(201).json(project);
  } catch (e: any) {
    if (e.code === "23503") throw new HttpError(400, "That folder or client does not exist");
    throw e;
  }
}));

projects.patch("/projects/:id", wrap(async (req, res) => {
  const projectId = id(req.params.id);
  const b = req.body;
  const updated = await tx(async (db) => {
    const before = (await db.query("SELECT * FROM projects WHERE id = $1 FOR UPDATE", [projectId])).rows[0];
    if (!before) throw new HttpError(404, "Project not found");
    const clientId = b.client_id === undefined ? before.client_id : b.client_id ? id(b.client_id, "client") : null;
    const { rows } = await db.query(
      `UPDATE projects SET name = $2, description = $3, status = $4, folder_id = $5, client_id = $6,
         updated_at = now()
       WHERE id = $1 RETURNING *`,
      [
        projectId,
        text(b.name, "Project title", false) ?? before.name,
        optText(b.description) ?? before.description,
        oneOf(b.status, PROJECT_STATUSES, "status") ?? before.status,
        b.folder_id ? id(b.folder_id, "folder") : before.folder_id,
        clientId,
      ]
    );
    const after = rows[0];
    if (after.status !== before.status) await log(db, projectId, `Project marked ${LABEL[after.status]}`);
    if (after.name !== before.name) await log(db, projectId, `Project renamed to “${after.name}”`);
    return after;
  });
  res.json(updated);
}));

projects.delete("/projects/:id", wrap(async (req, res) => {
  await pool.query("DELETE FROM projects WHERE id = $1", [id(req.params.id)]);
  res.status(204).end();
}));
