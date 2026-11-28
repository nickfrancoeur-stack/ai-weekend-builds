export type Status = "active" | "on_hold" | "completed";
export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
export type HardwareStatus = "needed" | "ordered" | "shipped" | "delivered";

export interface Client {
  id: number;
  name: string;
  open_count: number;
  total_count: number;
  default_folders: string[];
}

export interface Folder {
  id: number;
  name: string;
  color: string;
  client_id: number | null;
  sort_order: number;
  open_count: number;
  total_count: number;
}

export interface Project {
  id: number;
  folder_id: number;
  client_id: number | null;
  name: string;
  description: string;
  status: Status;
  created_at: string;
  updated_at: string;
  folder_name: string;
  folder_color: string;
  client_name: string | null;
  task_count: number;
  done_count: number;
  next_due: string | null;
}

export interface Hardware {
  id?: number;
  item: string;
  quantity: number;
  order_number: string;
  tracking_number: string;
  carrier: string;
  status: HardwareStatus;
}

export interface Task {
  id: number;
  project_id: number;
  title: string;
  description: string;
  status: TaskStatus;
  due_date: string | null;
  assigned_to: string;
  notes: string;
  hardware_required: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  hardware: Hardware[];
}

export type TaskInput = Partial<Omit<Task, "id" | "project_id" | "created_at" | "updated_at" | "completed_at">>;

export interface Activity {
  id: number;
  project_id: number;
  task_id: number | null;
  task_title: string | null;
  message: string;
  created_at: string;
}

export interface ProjectDetail extends Project {
  tasks: Task[];
  activity: Activity[];
}

export interface Summary {
  open: number;
  active: number;
  on_hold: number;
  completed: number;
  total: number;
  open_tasks: number;
  overdue_tasks: number;
}

export interface WeeklyReport {
  client: Client;
  week_start: string;
  week_end: string;
  generated_at: string;
  summary: {
    open_projects: number;
    tasks_completed_this_week: number;
    open_tasks: number;
    overdue_tasks: number;
    hardware_outstanding: number;
    activity_count: number;
  };
  projects: (Project & { tasks: (Task & { completed_this_week: boolean })[]; activity: Activity[] })[];
}

export const STATUS_LABEL: Record<Status, string> = {
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
};
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
};
export const HARDWARE_STATUS_LABEL: Record<HardwareStatus, string> = {
  needed: "Needed",
  ordered: "Ordered",
  shipped: "Shipped",
  delivered: "Delivered",
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  summary: () => request<Summary>("/api/summary"),
  clients: () => request<Client[]>("/api/clients"),
  createClient: (name: string) => request<Client>("/api/clients", send("POST", { name })),
  renameClient: (id: number, name: string) => request<Client>(`/api/clients/${id}`, send("PATCH", { name })),
  deleteClient: (id: number) => request<void>(`/api/clients/${id}`, send("DELETE")),
  folders: () => request<Folder[]>("/api/folders"),
  createFolder: (data: { name: string; color: string; client_id: number | null }) =>
    request<Folder>("/api/folders", send("POST", data)),
  deleteFolder: (id: number) => request<void>(`/api/folders/${id}`, send("DELETE")),

  projects: (params: { folder?: number; status?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params.folder) qs.set("folder", String(params.folder));
    if (params.status) qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    return request<Project[]>(`/api/projects?${qs}`);
  },
  project: (id: number) => request<ProjectDetail>(`/api/projects/${id}`),
  createProject: (data: Partial<Project>) => request<Project>("/api/projects", send("POST", data)),
  updateProject: (id: number, data: Partial<Project>) =>
    request<Project>(`/api/projects/${id}`, send("PATCH", data)),
  deleteProject: (id: number) => request<void>(`/api/projects/${id}`, send("DELETE")),

  createTask: (projectId: number, data: TaskInput) =>
    request<Task>(`/api/projects/${projectId}/tasks`, send("POST", data)),
  updateTask: (id: number, data: TaskInput) => request<Task>(`/api/tasks/${id}`, send("PATCH", data)),
  deleteTask: (id: number) => request<void>(`/api/tasks/${id}`, send("DELETE")),

  weeklyReport: (clientId: number, week: string) =>
    request<WeeklyReport>(`/api/reports/weekly?client=${clientId}&week=${week}`),
};

// ---------- Date helpers (all dates are local "YYYY-MM-DD") ----------
export const today = () => new Date().toLocaleDateString("en-CA");

export function addDays(day: string, n: number) {
  const d = new Date(day + "T00:00:00");
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}

export function mondayOf(day: string) {
  const d = new Date(day + "T00:00:00");
  return addDays(day, -((d.getDay() + 6) % 7));
}

export const fmtDay = (day: string | null, withYear = false) =>
  day
    ? new Date(day + "T00:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...(withYear ? { year: "numeric" } : {}),
      })
    : "";

export function dueState(due: string | null, done: boolean): "overdue" | "soon" | "" {
  if (!due || done) return "";
  const t = today();
  if (due < t) return "overdue";
  if (due <= addDays(t, 3)) return "soon";
  return "";
}
