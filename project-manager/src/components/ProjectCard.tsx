import { STATUS_LABEL, type Project, type Status } from "../api";

const relative = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

export function ProjectCard({
  project,
  onEdit,
  onStatus,
  onDelete,
}: {
  project: Project;
  onEdit: () => void;
  onStatus: (s: Status) => void;
  onDelete: () => void;
}) {
  const done = project.status === "completed";
  return (
    <article className={`card ${done ? "done" : ""}`} style={{ "--c": project.folder_color } as React.CSSProperties}>
      <div className="card-top">
        <span className="folder-tag">
          <i className="dot" /> {project.folder_name}
        </span>
        <span className={`status status-${project.status}`}>{STATUS_LABEL[project.status]}</span>
      </div>
      <h3 onClick={onEdit}>{project.name}</h3>
      {project.description && <p className="desc">{project.description}</p>}
      <div className="card-foot">
        <span className="muted">Updated {relative(project.updated_at)}</span>
        <div className="card-actions">
          <button className="icon-btn" title={done ? "Reopen" : "Mark complete"} onClick={() => onStatus(done ? "active" : "completed")}>
            {done ? "↺" : "✓"}
          </button>
          <button className="icon-btn" title="Edit" onClick={onEdit}>
            ✎
          </button>
          <button className="icon-btn danger" title="Delete" onClick={onDelete}>
            🗑
          </button>
        </div>
      </div>
    </article>
  );
}
