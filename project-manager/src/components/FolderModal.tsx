import { useState, type FormEvent } from "react";
import { Modal } from "./Modal";

const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#64748b"];

export function FolderModal({
  onSave,
  onClose,
}: {
  onSave: (data: { name: string; color: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[4]);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await onSave({ name, color });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title="New folder" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>
          <span>Folder name</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Personal" required />
        </label>
        <label>
          <span>Color</span>
          <div className="swatches">
            {COLORS.map((c) => (
              <button
                type="button"
                key={c}
                className={`swatch ${c === color ? "on" : ""}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={c}
              />
            ))}
          </div>
        </label>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!name.trim()}>
            Create folder
          </button>
        </div>
      </form>
    </Modal>
  );
}
