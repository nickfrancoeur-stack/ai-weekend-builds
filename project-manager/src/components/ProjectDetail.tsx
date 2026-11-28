import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  api, dueState, fmtDay, STATUS_LABEL, TASK_STATUS_LABEL, type Client, type Folder, type Project,
  type ProjectDetail as Detail, type Task, type TaskInput,
} from "../api";
import { ProjectModal } from "./ProjectModal";
import { TaskModal } from "./TaskModal";

const timeAgo = (iso: string) => {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export function ProjectDetail({
  projectId,
  folders,
  clients,
  onBack,
  onChanged,
}: {
  projectId: number;
  folders: Folder[];
  clients: Client[];
  onBack: () => void;
  onChanged: () => void;
}) {
  const [project, setProject] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [taskModal, setTaskModal] = useState<{ task?: Task } | null>(null);
  const [editingProject, setEditingProject] = useState(false);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickDue, setQuickDue] = useState("");
  const [showDone, setShowDone] = useState(true);

  const load = useCallback(async () => {
    try {
      setProject(await api.project(projectId));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const after = (p: Promise<unknown>) =>
    p.then(() => Promise.all([load(), onChanged()])).catch((e) => setError(e.message));

  async function quickAdd(e: FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await after(api.createTask(projectId, { title: quickTitle, due_date: quickDue || null }));
    setQuickTitle("");
    setQuickDue("");
  }

  async function saveTask(data: TaskInput) {
    if (taskModal?.task) await api.updateTask(taskModal.task.id, data);
    else await api.createTask(projectId, data);
    setTaskModal(null);
    await Promise.all([load(), onChanged()]);
  }

  function deleteTask(t: Task) {
    if (!confirm(`Delete the task “${t.title}”?`)) return;
    setTaskModal(null);
    after(api.deleteTask(t.id));
  }

  if (error && !project) return <div className="banner">{error}</div>;
  if (!project) return null;

  const pct = project.task_count ? Math.round((project.done_count / project.task_count) * 100) : 0;
  const tasks = showDone ? project.tasks : project.tasks.filter((t) => t.status !== "done");

  return (
    <div className="detail" style={{ "--c": project.folder_color } as React.CSSProperties}>
      <button className="back" onClick={onBack}>
        ← Back to projects
      </button>

      <header className="detail-head">
        <div>
          <div className="detail-meta">
            <span className="folder-tag"><i className="dot" /> {project.folder_name}</span>
            {project.client_name && <span className="client-tag">{project.client_name}</span>}
            <span className={`status status-${project.status}`}>{STATUS_LABEL[project.status]}</span>
          </div>
          <h1>{project.name}</h1>
          {project.description && <p className="detail-desc">{project.description}</p>}
        </div>
        <div className="topbar-actions">
          <button className="btn ghost bordered" onClick={() => setEditingProject(true)}>Edit project</button>
          <button className="btn primary" onClick={() => setTaskModal({})}>
            <span className="plus">+</span> Add task
          </button>
        </div>
      </header>

      {error && <div className="banner">{error}</div>}

      <div className="progress-card">
        <div className="progress-top">
          <span><strong>{project.done_count}</strong> of {project.task_count} tasks done</span>
          <span className="muted">
            {project.next_due ? `Next due ${fmtDay(project.next_due)}` : "No upcoming due dates"}
          </span>
        </div>
        <div className="bar"><div style={{ width: `${pct}%` }} /></div>
      </div>

      <div className="detail-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Tasks</h2>
            <label className="toggle">
              <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show completed
            </label>
          </div>

          <form className="quick-add" onSubmit={quickAdd}>
            <span className="plus muted">+</span>
            <input value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} placeholder="Add a task and press Enter…" />
            <input type="date" value={quickDue} onChange={(e) => setQuickDue(e.target.value)} aria-label="Due date" />
            <button className="btn primary small" disabled={!quickTitle.trim()}>Add</button>
          </form>

          {tasks.length === 0 ? (
            <p className="muted empty-tasks">No tasks yet. Things always come up, so add the first one above.</p>
          ) : (
            <ul className="task-list">
              {tasks.map((t) => {
                const done = t.status === "done";
                const due = dueState(t.due_date, done);
                return (
                  <li key={t.id} className={`task ${done ? "done" : ""}`}>
                    <button
                      className={`check ${done ? "on" : ""}`}
                      title={done ? "Mark not done" : "Mark done"}
                      onClick={() => after(api.updateTask(t.id, { status: done ? "todo" : "done" }))}
                    >
                      {done ? "✓" : ""}
                    </button>
                    <div className="task-body" onClick={() => setTaskModal({ task: t })}>
                      <div className="task-title">{t.title}</div>
                      {t.description && <div className="task-desc">{t.description}</div>}
                      <div className="task-tags">
                        {t.status !== "todo" && !done && (
                          <span className={`pill task-${t.status}`}>{TASK_STATUS_LABEL[t.status]}</span>
                        )}
                        {t.assigned_to && <span className="pill">👤 {t.assigned_to}</span>}
                        {t.hardware_required && t.hardware.length > 0 && (
                          <span className="pill">
                            📦 {t.hardware.length} hardware ·{" "}
                            {t.hardware.filter((h) => h.status === "delivered").length} delivered
                          </span>
                        )}
                        {t.notes && <span className="pill" title={t.notes}>📝 Notes</span>}
                      </div>
                    </div>
                    <input
                      type="date"
                      className={`due-input ${due}`}
                      value={t.due_date ?? ""}
                      title="Change due date"
                      onChange={(e) => after(api.updateTask(t.id, { due_date: e.target.value || null }))}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="panel activity">
          <div className="panel-head"><h2>Activity</h2></div>
          {project.activity.length === 0 ? (
            <p className="muted">Nothing yet.</p>
          ) : (
            <ul className="feed">
              {project.activity.map((a) => (
                <li key={a.id}>
                  <div>
                    {a.task_title && <strong>{a.task_title}: </strong>}
                    {a.message}
                  </div>
                  <span className="muted">{timeAgo(a.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      {taskModal && (
        <TaskModal
          task={taskModal.task}
          onSave={saveTask}
          onDelete={taskModal.task ? () => deleteTask(taskModal.task!) : undefined}
          onClose={() => setTaskModal(null)}
        />
      )}
      {editingProject && (
        <ProjectModal
          folders={folders}
          clients={clients}
          project={project as Project}
          onClose={() => setEditingProject(false)}
          onSave={async (data) => {
            await api.updateProject(project.id, data);
            setEditingProject(false);
            await Promise.all([load(), onChanged()]);
          }}
        />
      )}
    </div>
  );
}
