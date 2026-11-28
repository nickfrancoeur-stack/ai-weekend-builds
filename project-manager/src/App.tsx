import { useCallback, useEffect, useState } from "react";
import { api, type Folder, type Project, type Summary } from "./api";
import { FolderModal } from "./components/FolderModal";
import { ProjectCard } from "./components/ProjectCard";
import { ProjectModal } from "./components/ProjectModal";

type Filter = "open" | "completed" | "all";
type Editing = { project?: Project } | null;

export default function App() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [folderId, setFolderId] = useState<number | undefined>();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [addingFolder, setAddingFolder] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [f, p, s] = await Promise.all([
        api.folders(),
        api.projects({ folder: folderId, status: filter === "all" ? undefined : filter, q: query }),
        api.summary(),
      ]);
      setFolders(f);
      setProjects(p);
      setSummary(s);
      setError("");
    } catch (e) {
      setError((e as Error).message + " — is the API server and database running?");
    } finally {
      setLoading(false);
    }
  }, [folderId, filter, query]);

  useEffect(() => {
    const t = setTimeout(refresh, query ? 200 : 0);
    return () => clearTimeout(t);
  }, [refresh, query]);

  const current = folders.find((f) => f.id === folderId);
  const run = (p: Promise<unknown>) => p.then(refresh).catch((e) => setError(e.message));

  async function saveProject(data: Partial<Project>) {
    if (editing?.project) await api.updateProject(editing.project.id, data);
    else await api.createProject(data);
    setEditing(null);
    await refresh();
  }

  async function deleteProject(p: Project) {
    if (confirm(`Delete “${p.name}”? This can't be undone.`)) run(api.deleteProject(p.id));
  }

  async function deleteFolder(f: Folder) {
    if (!confirm(`Delete the folder “${f.name}”?`)) return;
    try {
      await api.deleteFolder(f.id);
      if (folderId === f.id) setFolderId(undefined);
      await refresh();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  const openInView = current ? current.open_count : summary?.open ?? 0;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">◆</div>
          <span>Projects</span>
        </div>

        <nav>
          <button className={`nav-item ${!folderId ? "active" : ""}`} onClick={() => setFolderId(undefined)}>
            <span className="nav-icon">▦</span>
            <span className="nav-label">All projects</span>
            <span className="count">{summary?.open ?? 0}</span>
          </button>

          <div className="nav-section">
            <span>Folders</span>
            <button className="icon-btn small" title="New folder" onClick={() => setAddingFolder(true)}>
              +
            </button>
          </div>

          {folders.map((f) => (
            <div key={f.id} className={`nav-item folder ${folderId === f.id ? "active" : ""}`} style={{ "--c": f.color } as React.CSSProperties}>
              <button className="nav-main" onClick={() => setFolderId(f.id)}>
                <span className="folder-icon" />
                <span className="nav-label">{f.name}</span>
              </button>
              <span className="count">{f.open_count}</span>
              {f.total_count === 0 && (
                <button className="icon-btn small remove" title="Delete empty folder" onClick={() => deleteFolder(f)}>
                  ✕
                </button>
              )}
            </div>
          ))}
        </nav>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">{current ? "Folder" : "Overview"}</p>
            <h1>{current?.name ?? "All projects"}</h1>
          </div>
          <div className="topbar-actions">
            <input className="search" placeholder="Search projects…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button className="btn primary" onClick={() => setEditing({})} disabled={!folders.length}>
              <span className="plus">+</span> New project
            </button>
          </div>
        </header>

        {error && <div className="banner">{error}</div>}

        <section className="stats">
          <div className="stat hero">
            <span className="stat-label">Open projects</span>
            <span className="stat-value">{openInView}</span>
            <span className="stat-sub">{current ? `in ${current.name}` : `across ${folders.length} folders`}</span>
          </div>
          {current ? (
            <>
              <div className="stat">
                <span className="stat-label">Total in folder</span>
                <span className="stat-value">{current.total_count}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Completed</span>
                <span className="stat-value">{current.total_count - current.open_count}</span>
              </div>
            </>
          ) : (
            folders.slice(0, 3).map((f) => (
              <button key={f.id} className="stat folder-stat" style={{ "--c": f.color } as React.CSSProperties} onClick={() => setFolderId(f.id)}>
                <span className="stat-label">
                  <i className="dot" /> {f.name}
                </span>
                <span className="stat-value">{f.open_count}</span>
                <span className="stat-sub">open · {f.total_count} total</span>
              </button>
            ))
          )}
        </section>

        <div className="toolbar">
          <div className="tabs">
            {(["open", "completed", "all"] as Filter[]).map((t) => (
              <button key={t} className={filter === t ? "on" : ""} onClick={() => setFilter(t)}>
                {t === "open" ? "Open" : t === "completed" ? "Completed" : "All"}
              </button>
            ))}
          </div>
          <span className="muted">
            {projects.length} {projects.length === 1 ? "project" : "projects"}
          </span>
        </div>

        {loading ? null : projects.length ? (
          <section className="grid">
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                onEdit={() => setEditing({ project: p })}
                onStatus={(status) => run(api.updateProject(p.id, { status }))}
                onDelete={() => deleteProject(p)}
              />
            ))}
          </section>
        ) : (
          <div className="empty">
            <div className="empty-icon">◇</div>
            <h3>{query ? "No matches" : filter === "completed" ? "Nothing completed yet" : "No projects here yet"}</h3>
            <p>{query ? "Try a different search." : "Create your first project to get started."}</p>
            {!query && (
              <button className="btn primary" onClick={() => setEditing({})} disabled={!folders.length}>
                <span className="plus">+</span> New project
              </button>
            )}
          </div>
        )}
      </main>

      {editing && (
        <ProjectModal
          folders={folders}
          project={editing.project}
          defaultFolderId={folderId}
          onSave={saveProject}
          onClose={() => setEditing(null)}
        />
      )}
      {addingFolder && (
        <FolderModal
          onClose={() => setAddingFolder(false)}
          onSave={async (data) => {
            const f = await api.createFolder(data);
            setAddingFolder(false);
            setFolderId(f.id);
            await refresh();
          }}
        />
      )}
    </div>
  );
}
