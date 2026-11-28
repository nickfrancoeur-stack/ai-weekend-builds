import { useCallback, useEffect, useState } from "react";
import { api, type Client, type Folder, type Project, type Summary } from "./api";
import { FolderModal } from "./components/FolderModal";
import { ProjectCard } from "./components/ProjectCard";
import { ProjectDetail } from "./components/ProjectDetail";
import { ClientsView } from "./components/ClientsView";
import { ProjectModal } from "./components/ProjectModal";
import { ReportView } from "./components/ReportView";

type Filter = "open" | "completed" | "all";
type Editing = { project?: Project } | null;
type Route =
  | { view: "dashboard" }
  | { view: "project"; id: number }
  | { view: "reports"; client?: number }
  | { view: "clients" };

function parseHash(): Route {
  const m = location.hash.match(/^#\/project\/(\d+)/);
  if (m) return { view: "project", id: Number(m[1]) };
  if (location.hash.startsWith("#/reports")) {
    const client = Number(new URLSearchParams(location.hash.split("?")[1] ?? "").get("client"));
    return { view: "reports", client: client || undefined };
  }
  if (location.hash.startsWith("#/clients")) return { view: "clients" };
  return { view: "dashboard" };
}
const go = (hash: string) => (location.hash = hash);

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [folderId, setFolderId] = useState<number | undefined>();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [addingFolder, setAddingFolder] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [f, c, p, s] = await Promise.all([
        api.folders(),
        api.clients(),
        api.projects({ folder: folderId, status: filter === "all" ? undefined : filter, q: query }),
        api.summary(),
      ]);
      setFolders(f);
      setClients(c);
      setProjects(p);
      setSummary(s);
      setError("");
    } catch (e) {
      setError((e as Error).message + " (is the API server and database running?)");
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

  function openFolder(id: number | undefined) {
    setFolderId(id);
    go("#/");
  }

  async function saveProject(data: Partial<Project>) {
    if (editing?.project) {
      await api.updateProject(editing.project.id, data);
      setEditing(null);
      await refresh();
    } else {
      const p = await api.createProject(data);
      setEditing(null);
      await refresh();
      go(`#/project/${p.id}`); // straight into the new project to add tasks
    }
  }

  function deleteProject(p: Project) {
    if (confirm(`Delete “${p.name}” and all of its tasks? This can't be undone.`)) run(api.deleteProject(p.id));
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
  const onDashboard = route.view === "dashboard";

  return (
    <div className="shell">
      <aside className="sidebar no-print">
        <div className="brand">
          <div className="logo">◆</div>
          <span>Projects</span>
        </div>

        <nav>
          <button className={`nav-item ${onDashboard && !folderId ? "active" : ""}`} onClick={() => openFolder(undefined)}>
            <span className="nav-icon">▦</span>
            <span className="nav-label">All projects</span>
            <span className="count">{summary?.open ?? 0}</span>
          </button>
          <button className={`nav-item ${route.view === "reports" ? "active" : ""}`} onClick={() => go("#/reports")}>
            <span className="nav-icon">▤</span>
            <span className="nav-label">Weekly reports</span>
          </button>
          <button className={`nav-item ${route.view === "clients" ? "active" : ""}`} onClick={() => go("#/clients")}>
            <span className="nav-icon">◎</span>
            <span className="nav-label">Clients</span>
            <span className="count">{clients.length}</span>
          </button>

          <div className="nav-section">
            <span>Folders</span>
            <button className="icon-btn small" title="New folder" onClick={() => setAddingFolder(true)}>+</button>
          </div>

          {folders.map((f) => (
            <div key={f.id} className={`nav-item folder ${onDashboard && folderId === f.id ? "active" : ""}`} style={{ "--c": f.color } as React.CSSProperties}>
              <button className="nav-main" onClick={() => openFolder(f.id)}>
                <span className="folder-icon" />
                <span className="nav-label">{f.name}</span>
              </button>
              <span className="count">{f.open_count}</span>
              {f.total_count === 0 && (
                <button className="icon-btn small remove" title="Delete empty folder" onClick={() => deleteFolder(f)}>✕</button>
              )}
            </div>
          ))}
        </nav>
      </aside>

      <main className="main">
        {route.view === "project" && (
          <ProjectDetail
            key={route.id}
            projectId={route.id}
            folders={folders}
            clients={clients}
            onBack={() => go("#/")}
            onChanged={refresh}
          />
        )}

        {route.view === "reports" && <ReportView key={route.client ?? 0} clients={clients} initialClientId={route.client} />}

        {route.view === "clients" && <ClientsView clients={clients} onChanged={refresh} />}

        {onDashboard && (
          <>
            <header className="topbar">
              <div>
                <p className="eyebrow">{current ? "Folder" : "Overview"}</p>
                <h1>{current?.name ?? "All projects"}</h1>
              </div>
              <div className="topbar-actions">
                <input className="search" placeholder="Search projects and tasks…" value={query} onChange={(e) => setQuery(e.target.value)} />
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
                <span className="stat-sub">
                  {current
                    ? `in ${current.name}`
                    : `${summary?.open_tasks ?? 0} open tasks${summary?.overdue_tasks ? ` · ${summary.overdue_tasks} overdue` : ""}`}
                </span>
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
                  <button key={f.id} className="stat folder-stat" style={{ "--c": f.color } as React.CSSProperties} onClick={() => openFolder(f.id)}>
                    <span className="stat-label"><i className="dot" /> {f.name}</span>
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
              <span className="muted">{projects.length} {projects.length === 1 ? "project" : "projects"}</span>
            </div>

            {loading ? null : projects.length ? (
              <section className="grid">
                {projects.map((p) => (
                  <ProjectCard
                    key={p.id}
                    project={p}
                    onOpen={() => go(`#/project/${p.id}`)}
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
          </>
        )}
      </main>

      {editing && (
        <ProjectModal
          folders={folders}
          clients={clients}
          project={editing.project}
          defaultFolderId={folderId}
          onSave={saveProject}
          onClose={() => setEditing(null)}
        />
      )}
      {addingFolder && (
        <FolderModal
          clients={clients}
          onClose={() => setAddingFolder(false)}
          onSave={async (data) => {
            const f = await api.createFolder(data);
            setAddingFolder(false);
            openFolder(f.id);
            await refresh();
          }}
        />
      )}
    </div>
  );
}
