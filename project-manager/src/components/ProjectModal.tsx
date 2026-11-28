import { useState, type FormEvent } from "react";
import { STATUS_LABEL, type Client, type Folder, type Project, type Status } from "../api";
import { Modal } from "./Modal";

export function ProjectModal({
  folders,
  clients,
  project,
  defaultFolderId,
  onSave,
  onClose,
}: {
  folders: Folder[];
  clients: Client[];
  project?: Project;
  defaultFolderId?: number;
  onSave: (data: Partial<Project>) => Promise<void>;
  onClose: () => void;
}) {
  const initialFolder = project?.folder_id ?? defaultFolderId ?? folders[0]?.id;
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [folderId, setFolderId] = useState(initialFolder);
  const [clientId, setClientId] = useState<number | null>(
    project ? project.client_id : folders.find((f) => f.id === initialFolder)?.client_id ?? null
  );
  const [clientTouched, setClientTouched] = useState(Boolean(project));
  const [status, setStatus] = useState<Status>(project?.status ?? "active");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function pickFolder(f: Folder) {
    setFolderId(f.id);
    // Follow the folder's default client until the client is picked by hand.
    if (!clientTouched) setClientId(f.client_id);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({ name, description, folder_id: folderId, client_id: clientId, status });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <Modal title={project ? "Edit project" : "New project"} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>
          <span>Project title</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Branch network refresh" required />
        </label>

        <div className="field">
          <span>Folder</span>
          <div className="chip-group">
            {folders.map((f) => (
              <button
                type="button"
                key={f.id}
                className={`chip ${folderId === f.id ? "selected" : ""}`}
                style={{ "--c": f.color } as React.CSSProperties}
                onClick={() => pickFolder(f)}
              >
                <i className="dot" /> {f.name}
              </button>
            ))}
          </div>
        </div>

        <label>
          <span>Client</span>
          <select
            value={clientId ?? ""}
            onChange={(e) => {
              setClientTouched(true);
              setClientId(e.target.value ? Number(e.target.value) : null);
            }}
          >
            <option value="">No client (internal)</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Description</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
        </label>

        <div className="field">
          <span>Status</span>
          <div className="segmented">
            {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
              <button type="button" key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </div>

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
