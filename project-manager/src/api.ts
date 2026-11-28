export type Status = "active" | "on_hold" | "completed";

export interface Folder {
  id: number;
  name: string;
  color: string;
  sort_order: number;
  open_count: number;
  total_count: number;
}

export interface Project {
  id: number;
  folder_id: number;
  name: string;
  description: string;
  status: Status;
  created_at: string;
  updated_at: string;
  folder_name: string;
  folder_color: string;
}

export interface Summary {
  open: number;
  active: number;
  on_hold: number;
  completed: number;
  total: number;
}

export const STATUS_LABEL: Record<Status, string> = {
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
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
  folders: () => request<Folder[]>("/api/folders"),
  createFolder: (data: { name: string; color: string }) =>
    request<Folder>("/api/folders", send("POST", data)),
  deleteFolder: (id: number) => request<void>(`/api/folders/${id}`, send("DELETE")),
  projects: (params: { folder?: number; status?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params.folder) qs.set("folder", String(params.folder));
    if (params.status) qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    return request<Project[]>(`/api/projects?${qs}`);
  },
  createProject: (data: Partial<Project>) => request<Project>("/api/projects", send("POST", data)),
  updateProject: (id: number, data: Partial<Project>) =>
    request<Project>(`/api/projects/${id}`, send("PATCH", data)),
  deleteProject: (id: number) => request<void>(`/api/projects/${id}`, send("DELETE")),
};
