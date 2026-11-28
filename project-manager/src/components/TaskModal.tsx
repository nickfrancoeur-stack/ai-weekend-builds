import { useState, type FormEvent } from "react";
import {
  HARDWARE_STATUS_LABEL, TASK_STATUS_LABEL, type Hardware, type HardwareStatus, type Task, type TaskInput,
  type TaskStatus,
} from "../api";
import { Modal } from "./Modal";

const blankHardware = (): Hardware => ({
  item: "", quantity: 1, order_number: "", tracking_number: "", carrier: "", status: "needed",
});

export function TaskModal({
  task,
  onSave,
  onDelete,
  onClose,
}: {
  task?: Task;
  onSave: (data: TaskInput) => Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "todo");
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [assignedTo, setAssignedTo] = useState(task?.assigned_to ?? "");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [hardwareRequired, setHardwareRequired] = useState(task?.hardware_required ?? false);
  const [hardware, setHardware] = useState<Hardware[]>(
    task?.hardware.length ? task.hardware : [blankHardware()]
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const setRow = (i: number, patch: Partial<Hardware>) =>
    setHardware((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({
        title,
        description,
        status,
        due_date: dueDate || null,
        assigned_to: assignedTo,
        notes,
        hardware_required: hardwareRequired,
        hardware: hardwareRequired ? hardware.filter((h) => h.item.trim()) : [],
      });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <Modal title={task ? "Edit task" : "New task"} onClose={onClose} wide>
      <form onSubmit={submit} className="form">
        <label>
          <span>Task</span>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to happen?" required />
        </label>

        <div className="row-3">
          <label>
            <span>Due date</span>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <label>
            <span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {(Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Assigned resources</span>
            <input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="e.g. Mike (IT), vendor" />
          </label>
        </div>

        <label>
          <span>Description</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details, scope, acceptance…" />
        </label>

        <label>
          <span>Notes</span>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Follow-ups, blockers, anything to remember" />
        </label>

        <div className="hardware-box">
          <div className="hardware-q">
            <span>Is any hardware required?</span>
            <div className="segmented">
              <button type="button" className={!hardwareRequired ? "on" : ""} onClick={() => setHardwareRequired(false)}>
                No
              </button>
              <button type="button" className={hardwareRequired ? "on" : ""} onClick={() => setHardwareRequired(true)}>
                Yes
              </button>
            </div>
          </div>

          {hardwareRequired && (
            <div className="hw-list">
              {hardware.map((h, i) => (
                <div className="hw-row" key={h.id ?? `new-${i}`}>
                  <input className="hw-item" placeholder="Hardware item" value={h.item} onChange={(e) => setRow(i, { item: e.target.value })} />
                  <input className="hw-qty" type="number" min={1} aria-label="Quantity" value={h.quantity}
                    onChange={(e) => setRow(i, { quantity: Math.max(1, Number(e.target.value) || 1) })} />
                  <select value={h.status} onChange={(e) => setRow(i, { status: e.target.value as HardwareStatus })}>
                    {(Object.keys(HARDWARE_STATUS_LABEL) as HardwareStatus[]).map((s) => (
                      <option key={s} value={s}>{HARDWARE_STATUS_LABEL[s]}</option>
                    ))}
                  </select>
                  <input placeholder="Order #" value={h.order_number} onChange={(e) => setRow(i, { order_number: e.target.value })} />
                  <input placeholder="Carrier" value={h.carrier} onChange={(e) => setRow(i, { carrier: e.target.value })} />
                  <input placeholder="Tracking #" value={h.tracking_number} onChange={(e) => setRow(i, { tracking_number: e.target.value })} />
                  <button type="button" className="icon-btn danger" title="Remove item"
                    onClick={() => setHardware((rows) => (rows.length > 1 ? rows.filter((_, j) => j !== i) : [blankHardware()]))}>
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="btn ghost small" onClick={() => setHardware((rows) => [...rows, blankHardware()])}>
                + Add hardware item
              </button>
            </div>
          )}
        </div>

        {error && <p className="error">{error}</p>}

        <div className="form-actions">
          {onDelete && (
            <button type="button" className="btn ghost danger-text" onClick={onDelete} style={{ marginRight: "auto" }}>
              Delete task
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={saving || !title.trim()}>
            {saving ? "Saving…" : task ? "Save task" : "Add task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
