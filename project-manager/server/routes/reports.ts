import { Router } from "express";
import { pool } from "../db.ts";
import { date, HttpError, id, wrap } from "../util.ts";

export const reports = Router();

/**
 * Weekly client report. `week` is any date in the wanted week; the report covers
 * Monday 00:00 through the following Monday. Includes every open project for the
 * client, plus any project that was completed or touched during that week.
 */
reports.get("/reports/weekly", wrap(async (req, res) => {
  const clientId = id(req.query.client, "client");
  const week = date(req.query.week ?? new Date().toLocaleDateString("en-CA"), "week")!;

  const client = (await pool.query("SELECT * FROM clients WHERE id = $1", [clientId])).rows[0];
  if (!client) throw new HttpError(404, "Client not found");

  const range = (
    await pool.query(
      `SELECT date_trunc('week', $1::date)::date AS start,
              (date_trunc('week', $1::date) + interval '6 days')::date AS end`,
      [week]
    )
  ).rows[0] as { start: string; end: string };
  // Bounds as timestamps for the activity window: [start, start + 7 days)
  const params = [clientId, range.start];
  const inWeek = (col: string) => `${col} >= $2::date AND ${col} < $2::date + 7`;

  const projectRows = (
    await pool.query(
      `SELECT p.*, f.name AS folder_name,
         (SELECT count(*) FROM tasks t WHERE t.project_id = p.id)::int AS task_count,
         (SELECT count(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done')::int AS done_count
       FROM projects p JOIN folders f ON f.id = p.folder_id
       WHERE p.client_id = $1
         AND p.created_at < $2::date + 7
         AND (p.status <> 'completed'
              OR EXISTS (SELECT 1 FROM activity a WHERE a.project_id = p.id AND ${inWeek("a.created_at")}))
       ORDER BY (p.status = 'completed'), p.name`,
      params
    )
  ).rows;

  const ids = projectRows.map((p) => p.id);
  const taskRows = ids.length
    ? (
        await pool.query(
          `SELECT t.*, coalesce(
             (SELECT json_agg(h ORDER BY h.id) FROM hardware_items h WHERE h.task_id = t.id), '[]') AS hardware,
             (t.completed_at IS NOT NULL AND ${inWeek("t.completed_at")}) AS completed_this_week
           FROM tasks t WHERE t.project_id = ANY($1)
           ORDER BY (t.status = 'done'), t.due_date NULLS LAST, t.id`,
          [ids, range.start]
        )
      ).rows
    : [];
  const activityRows = ids.length
    ? (
        await pool.query(
          `SELECT a.*, t.title AS task_title FROM activity a LEFT JOIN tasks t ON t.id = a.task_id
           WHERE a.project_id = ANY($1) AND a.created_at >= $2::date AND a.created_at < $2::date + 7
           ORDER BY a.created_at, a.id`,
          [ids, range.start]
        )
      ).rows
    : [];

  const projects = projectRows.map((p) => ({
    ...p,
    tasks: taskRows.filter((t) => t.project_id === p.id),
    activity: activityRows.filter((a) => a.project_id === p.id),
  }));

  const today = new Date().toLocaleDateString("en-CA");
  const allTasks = projects.flatMap((p) => p.tasks);
  const allHardware = allTasks.flatMap((t) => t.hardware);
  res.json({
    client,
    week_start: range.start,
    week_end: range.end,
    generated_at: new Date().toISOString(),
    summary: {
      open_projects: projects.filter((p) => p.status !== "completed").length,
      tasks_completed_this_week: allTasks.filter((t) => t.completed_this_week).length,
      open_tasks: allTasks.filter((t) => t.status !== "done").length,
      overdue_tasks: allTasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length,
      hardware_outstanding: allHardware.filter((h: any) => h.status !== "delivered").length,
      activity_count: activityRows.length,
    },
    projects,
  });
}));
