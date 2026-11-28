import { useState, type FormEvent } from "react";
import { STATUS_LABEL, type Folder, type Project, type Status } from "../api";
import { Modal } from "./Modal";

export function ProjectModal({
  folders,
  project,
  defaultFolderId,
  onSave,
  onClose,
}: {
  folders: Folder[];
  project?: Project;
  defaultFolderId?: number;
  onSave: (data: Partial<Project>) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [folderId, setFolderId] = useState(project?.folder_id ?? defaultFolderId ?? folders[0]?.id);
  const [status, setStatus] = useState<Status>(project?.status ?? "active");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({ name, description, folder_id: folderId, status });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <Modal title={project ? "Edit project" : "New project"} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>
          <span>Project name</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Q1 reporting dashboard" required />
        </label>

        <label>
          <span>Folder</span>
          <div className="chip-group">
            {folders.map((f) => (
              <button
                type="button"
                key={f.id}
                className={`chip ${folderId === f.id ? "selected" : ""}`}
                style={{ "--c": f.color } as React.CSSProperties}
                onClick={() => setFolderId(f.id)}
              >
                <i className="dot" /> {f.name}
              </button>
            ))}
          </div>
        </label>

        <label>
          <span>Description</span>
          <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
        </label>

        <label>
          <span>Status</span>
          <div className="segmented">
            {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
              <button type="button" key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </label>

        {error && <p className="error">{error}</p>}

        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={saving || !name.trim() || !folderId}>
            {saving ? "Saving…" : project ? "Save changes" : "Create project"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
