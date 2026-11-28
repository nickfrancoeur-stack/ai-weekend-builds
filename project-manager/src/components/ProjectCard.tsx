import { dueState, fmtDay, STATUS_LABEL, type Project, type Status } from "../api";

export function ProjectCard({
  project,
  onOpen,
  onEdit,
  onStatus,
  onDelete,
}: {
  project: Project;
  onOpen: () => void;
  onEdit: () => void;
  onStatus: (s: Status) => void;
  onDelete: () => void;
}) {
  const done = project.status === "completed";
  const pct = project.task_count ? Math.round((project.done_count / project.task_count) * 100) : 0;
  const due = dueState(project.next_due, done);
  return (
    <article className={`card ${done ? "done" : ""}`} style={{ "--c": project.folder_color } as React.CSSProperties}>
      <div className="card-top">
        <span className="folder-tag">
          <i className="dot" /> {project.folder_name}
          {project.client_name && <span className="client-tag">{project.client_name}</span>}
        </span>
        <span className={`status status-${project.status}`}>{STATUS_LABEL[project.status]}</span>
      </div>
      <h3 onClick={onOpen}>{project.name}</h3>
      {project.description && <p className="desc">{project.description}</p>}

      <div className="card-progress" onClick={onOpen}>
        <div className="bar"><div style={{ width: `${pct}%` }} /></div>
        <div className="card-progress-text">
          <span>{project.task_count ? `${project.done_count}/${project.task_count} tasks` : "No tasks yet"}</span>
          {project.next_due && !done && <span className={`due-text ${due}`}>Next due {fmtDay(project.next_due)}</span>}
        </div>
      </div>

      <div className="card-foot">
        <button className="link" onClick={onOpen}>Open →</button>
        <div className="card-actions">
          <button className="icon-btn" title={done ? "Reopen" : "Mark complete"} onClick={() => onStatus(done ? "active" : "completed")}>
            {done ? "↺" : "✓"}
          </button>
          <button className="icon-btn" title="Edit" onClick={onEdit}>✎</button>
          <button className="icon-btn danger" title="Delete" onClick={onDelete}>🗑</button>
        </div>
      </div>
    </article>
  );
}
