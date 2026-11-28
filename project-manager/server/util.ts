import type { NextFunction, Request, Response } from "express";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

/** A required, non-empty string (or undefined when optional and absent). */
export function text(v: unknown, field: string, required = true): string | undefined {
  if (v === undefined && !required) return undefined;
  if (typeof v !== "string" || (required && !v.trim())) throw new HttpError(400, `${field} is required`);
  return v.trim();
}

/** An optional string that may be blank. */
export const optText = (v: unknown) => (typeof v === "string" ? v.trim() : undefined);

export function id(v: unknown, field = "id"): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${field}`);
  return n;
}

export function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): T | undefined {
  if (v === undefined) return undefined;
  if (!allowed.includes(v as T)) throw new HttpError(400, `Invalid ${field}`);
  return v as T;
}

/** "YYYY-MM-DD", null to clear, or undefined when absent. */
export function date(v: unknown, field: string): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v)))
    throw new HttpError(400, `Invalid ${field}`);
  return v;
}

export const fmtDate = (d: string | null) =>
  d ? new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "none";

export const PROJECT_STATUSES = ["active", "on_hold", "completed"] as const;
export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done"] as const;
export const HARDWARE_STATUSES = ["needed", "ordered", "shipped", "delivered"] as const;

export const LABEL: Record<string, string> = {
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
  needed: "Needed",
  ordered: "Ordered",
  shipped: "Shipped",
  delivered: "Delivered",
};
