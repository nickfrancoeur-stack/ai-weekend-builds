import { Router } from "express";
import type { PoolClient } from "pg";
import { log, tx } from "../db.ts";
import {
  date, fmtDate, HARDWARE_STATUSES, HttpError, id, LABEL, oneOf, optText, TASK_STATUSES, text, wrap,
} from "../util.ts";

export const tasks = Router();

interface HardwareInput {
  id?: number;
  item: string;
  quantity: number;
  order_number: string;
  tracking_number: string;
  carrier: string;
  status: string;
}

function parseHardware(v: unknown): HardwareInput[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) throw new HttpError(400, "hardware must be a list");
  return v
    .filter((h) => h && typeof h.item === "string" && h.item.trim())
    .map((h) => {
      const quantity = h.quantity === undefined || h.quantity === "" ? 1 : Number(h.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, "Hardware quantity must be 1 or more");
      return {
        id: h.id ? id(h.id, "hardware id") : undefined,
        item: h.item.trim(),
        quantity,
        order_number: optText(h.order_number) ?? "",
        tracking_number: optText(h.tracking_number) ?? "",
        carrier: optText(h.carrier) ?? "",
        status: oneOf(h.status, HARDWARE_STATUSES, "hardware status") ?? "needed",
      };
    });
}

/** Make a task's hardware list match `items`, logging what changed. */
async function syncHardware(db: PoolClient, projectId: number, taskId: number, items: HardwareInput[]) {
  const existing = (await db.query("SELECT * FROM hardware_items WHERE task_id = $1", [taskId])).rows;
  const byId = new Map(existing.map((h) => [h.id, h]));
  const keep = new Set(items.filter((h) => h.id).map((h) => h.id));

  for (const old of existing) {
    if (!keep.has(old.id)) {
      await db.query("DELETE FROM hardware_items WHERE id = $1", [old.id]);
      await log(db, projectId, `Hardware removed: ${old.item}`, taskId);
    }
  }
  for (const h of items) {
    const old = h.id ? byId.get(h.id) : undefined;
    if (!old) {
      await db.query(
        `INSERT INTO hardware_items (task_id, item, quantity, order_number, tracking_number, carrier, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [taskId, h.item, h.quantity, h.order_number, h.tracking_number, h.carrier, h.status]
      );
      await log(db, projectId, `Hardware added: ${h.quantity} × ${h.item} (${LABEL[h.status]})`, taskId);
      continue;
    }
    const changed = (["item", "quantity", "order_number", "tracking_number", "carrier", "status"] as const)
      .some((k) => old[k] !== h[k]);
    if (!changed) continue;
    await db.query(
      `UPDATE hardware_items SET item = $2, quantity = $3, order_number = $4, tracking_number = $5,
         carrier = $6, status = $7, updated_at = now() WHERE id = $1`,
      [old.id, h.item, h.quantity, h.order_number, h.tracking_number, h.carrier, h.status]
    );
    if (old.status !== h.status) await log(db, projectId, `${h.item}: ${LABEL[h.status]}`, taskId);
    if (old.order_number !== h.order_number && h.order_number)
      await log(db, projectId, `${h.item}: order # ${h.order_number}`, taskId);
    if (old.tracking_number !== h.tracking_number && h.tracking_number)
      await log(db, projectId, `${h.item}: tracking ${h.carrier ? h.carrier + " " : ""}${h.tracking_number}`, taskId);
  }
}

const touchProject = (db: PoolClient, projectId: number) =>
  db.query("UPDATE projects SET updated_at = now() WHERE id = $1", [projectId]);

tasks.post("/projects/:id/tasks", wrap(async (req, res) => {
  const projectId = id(req.params.id);
  const b = req.body;
  const title = text(b.title, "Task title")!;
  const status = oneOf(b.status, TASK_STATUSES, "status") ?? "todo";
  const hardware = parseHardware(b.hardware) ?? [];
  const task = await tx(async (db) => {
    const exists = await db.query("SELECT 1 FROM projects WHERE id = $1", [projectId]);
    if (!exists.rowCount) throw new HttpError(404, "Project not found");
    const { rows } = await db.query(
      `INSERT INTO tasks (project_id, title, description, status, due_date, assigned_to, notes,
         hardware_required, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $4 = 'done' THEN now() END) RETURNING *`,
      [projectId, title, optText(b.description) ?? "", status, date(b.due_date, "due date") ?? null,
       optText(b.assigned_to) ?? "", optText(b.notes) ?? "", Boolean(b.hardware_required)]
    );
    const t = rows[0];
    await log(db, projectId, `Task added${t.due_date ? `, due ${fmtDate(t.due_date)}` : ""}`, t.id);
    if (t.hardware_required) await syncHardware(db, projectId, t.id, hardware);
    await touchProject(db, projectId);
    return t;
  });
  res.status(201).json(task);
}));

tasks.patch("/tasks/:id", wrap(async (req, res) => {
  const taskId = id(req.params.id);
  const b = req.body;
  const hardware = parseHardware(b.hardware);
  const task = await tx(async (db) => {
    const before = (await db.query("SELECT * FROM tasks WHERE id = $1 FOR UPDATE", [taskId])).rows[0];
    if (!before) throw new HttpError(404, "Task not found");
    const dueDate = date(b.due_date, "due date");
    const next = {
      title: text(b.title, "Task title", false) ?? before.title,
      description: optText(b.description) ?? before.description,
      status: oneOf(b.status, TASK_STATUSES, "status") ?? before.status,
      due_date: dueDate === undefined ? before.due_date : dueDate,
      assigned_to: optText(b.assigned_to) ?? before.assigned_to,
      notes: optText(b.notes) ?? before.notes,
      hardware_required: b.hardware_required === undefined ? before.hardware_required : Boolean(b.hardware_required),
    };
    const { rows } = await db.query(
      `UPDATE tasks SET title = $2, description = $3, status = $4, due_date = $5, assigned_to = $6,
         notes = $7, hardware_required = $8, updated_at = now(),
         completed_at = CASE WHEN $4 = 'done' THEN coalesce(completed_at, now()) END
       WHERE id = $1 RETURNING *`,
      [taskId, next.title, next.description, next.status, next.due_date, next.assigned_to, next.notes,
       next.hardware_required]
    );
    const after = rows[0];
    const p = after.project_id;

    if (after.status !== before.status)
      await log(db, p, after.status === "done" ? "Task completed" : `Task moved to ${LABEL[after.status]}`, taskId);
    if (after.due_date !== before.due_date)
      await log(db, p, before.due_date
        ? `Due date changed from ${fmtDate(before.due_date)} to ${fmtDate(after.due_date)}`
        : `Due date set to ${fmtDate(after.due_date)}`, taskId);
    if (after.assigned_to !== before.assigned_to && after.assigned_to)
      await log(db, p, `Assigned to ${after.assigned_to}`, taskId);
    if (after.notes !== before.notes && after.notes) await log(db, p, "Notes updated", taskId);
    if (after.title !== before.title) await log(db, p, `Task renamed from “${before.title}”`, taskId);

    if (!after.hardware_required && before.hardware_required) await syncHardware(db, p, taskId, []);
    else if (after.hardware_required && hardware) await syncHardware(db, p, taskId, hardware);

    await touchProject(db, p);
    return after;
  });
  res.json(task);
}));

tasks.delete("/tasks/:id", wrap(async (req, res) => {
  const taskId = id(req.params.id);
  await tx(async (db) => {
    const { rows } = await db.query("DELETE FROM tasks WHERE id = $1 RETURNING project_id, title", [taskId]);
    if (rows[0]) {
      await log(db, rows[0].project_id, `Task removed: ${rows[0].title}`);
      await touchProject(db, rows[0].project_id);
    }
  });
  res.status(204).end();
}));

