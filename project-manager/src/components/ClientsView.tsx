import { useState, type FormEvent } from "react";
import { api, type Client } from "../api";

function ClientRow({ client, onChanged }: { client: Client; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(client.name);
  const [error, setError] = useState("");

  async function save(e: FormEvent) {
    e.preventDefault();
    if (name.trim() === client.name) return setEditing(false);
    try {
      await api.renameClient(client.id, name);
      setEditing(false);
      setError("");
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove() {
    if (!confirm(`Delete the client “${client.name}”?`)) return;
    try {
      await api.deleteClient(client.id);
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const initials = client.name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const inUse = client.total_count > 0;

  return (
    <li className="client-row">
      <div className="client-avatar">{initials || "?"}</div>
      <div className="client-main">
        {editing ? (
          <form className="client-rename" onSubmit={save}>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (setName(client.name), setEditing(false), setError(""))} />
            <button className="btn primary small" disabled={!name.trim()}>Save</button>
            <button type="button" className="btn ghost small" onClick={() => { setName(client.name); setEditing(false); setError(""); }}>Cancel</button>
          </form>
        ) : (
          <div className="client-name">{client.name}</div>
        )}
        <div className="client-sub">
          <span><strong>{client.open_count}</strong> open</span>
          <span>·</span>
          <span>{client.total_count} total {client.total_count === 1 ? "project" : "projects"}</span>
          {client.default_folders.length > 0 && (
            <>
              <span>·</span>
              <span>Default for {client.default_folders.join(", ")}</span>
            </>
          )}
        </div>
        {error && <p className="error">{error}</p>}
      </div>
      {!editing && (
        <div className="client-actions">
          <a className="btn ghost bordered small" href={`#/reports?client=${client.id}`}>Weekly report</a>
          <button className="icon-btn" title="Rename" onClick={() => setEditing(true)}>✎</button>
          <button
            className="icon-btn danger"
            title={inUse ? "Move this client's projects to another client before deleting" : "Delete client"}
            disabled={inUse}
            onClick={remove}
          >
            🗑
          </button>
        </div>
      )}
    </li>
  );
}

export function ClientsView({ clients, onChanged }: { clients: Client[]; onChanged: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    try {
      await api.createClient(name);
      setName("");
      setError("");
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="clients-page">
      <header className="topbar">
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Clients</h1>
        </div>
      </header>

      <p className="muted page-intro">
        Clients appear in the project form and the weekly report dropdown. A client with projects can't be deleted
        until those projects are moved to another client.
      </p>

      <form className="quick-add client-add" onSubmit={add}>
        <span className="plus muted">+</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New client name, e.g. Acme Corp" />
        <button className="btn primary small" disabled={!name.trim()}>Add client</button>
      </form>
      {error && <p className="error">{error}</p>}

      <ul className="client-list panel">
        {clients.map((c) => (
          <ClientRow key={`${c.id}-${c.name}`} client={c} onChanged={onChanged} />
        ))}
        {clients.length === 0 && <li className="muted empty-tasks">No clients yet. Add your first one above.</li>}
      </ul>
    </div>
  );
}
