import { useEffect, useState } from "react";
import {
  addDays, api, dueState, fmtDay, HARDWARE_STATUS_LABEL, mondayOf, STATUS_LABEL, TASK_STATUS_LABEL, today,
  type Client, type WeeklyReport,
} from "../api";

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function toCsv(r: WeeklyReport, includeNotes: boolean) {
  const head = ["Project", "Project status", "Progress", "Task", "Task status", "Assigned resources", "Due date",
    "Completed this week", "Description", ...(includeNotes ? ["Notes"] : []),
    "Hardware item", "Qty", "Hardware status", "Order #", "Carrier", "Tracking #"];
  const rows: unknown[][] = [];
  for (const p of r.projects) {
    const progress = `${p.done_count}/${p.task_count}`;
    if (!p.tasks.length) rows.push([p.name, STATUS_LABEL[p.status], progress]);
    for (const t of p.tasks) {
      const base = [p.name, STATUS_LABEL[p.status], progress, t.title, TASK_STATUS_LABEL[t.status], t.assigned_to,
        t.due_date ?? "", t.completed_this_week ? "Yes" : "", t.description, ...(includeNotes ? [t.notes] : [])];
      const hw = t.hardware_required ? t.hardware : [];
      if (!hw.length) rows.push(base);
      for (const h of hw)
        rows.push([...base, h.item, h.quantity, HARDWARE_STATUS_LABEL[h.status], h.order_number, h.carrier, h.tracking_number]);
    }
  }
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function ReportView({ clients, initialClientId }: { clients: Client[]; initialClientId?: number }) {
  const [clientId, setClientId] = useState<number | undefined>(initialClientId ?? clients[0]?.id);
  const [week, setWeek] = useState(mondayOf(today()));
  const [includeNotes, setIncludeNotes] = useState(true);
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // Fall back to the first client if none is picked or the picked one was deleted.
    if (clients.length && !clients.some((c) => c.id === clientId)) setClientId(clients[0].id);
  }, [clients, clientId]);

  useEffect(() => {
    if (!clientId) return;
    api.weeklyReport(clientId, week).then(setReport, (e) => setError(e.message));
  }, [clientId, week]);

  const fileBase = report
    ? `${report.client.name} weekly report ${report.week_start}`
    : "weekly report";

  function downloadPdf() {
    const prev = document.title;
    document.title = fileBase; // browsers use the title as the PDF file name
    window.print();
    document.title = prev;
  }

  function downloadCsv() {
    if (!report) return;
    const blob = new Blob(["﻿" + toCsv(report, includeNotes)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${fileBase}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const isThisWeek = week === mondayOf(today());

  return (
    <div className="report-page">
      <header className="topbar no-print">
        <div>
          <p className="eyebrow">Reports</p>
          <h1>Weekly client report</h1>
        </div>
        <div className="topbar-actions">
          <button className="btn ghost bordered" onClick={downloadCsv} disabled={!report}>Download Excel (CSV)</button>
          <button className="btn primary" onClick={downloadPdf} disabled={!report}>Download PDF</button>
        </div>
      </header>

      <div className="report-controls no-print">
        <label>
          <span>Client</span>
          <select value={clientId ?? ""} onChange={(e) => setClientId(Number(e.target.value))}>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div className="field">
          <span>Week</span>
          <div className="week-picker">
            <button className="icon-btn" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week">‹</button>
            <input type="date" value={week} onChange={(e) => e.target.value && setWeek(mondayOf(e.target.value))} />
            <button className="icon-btn" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week">›</button>
            {!isThisWeek && <button className="btn ghost small" onClick={() => setWeek(mondayOf(today()))}>This week</button>}
          </div>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} />
          Include task notes
        </label>
      </div>

      {error && <div className="banner no-print">{error}</div>}

      {report && (
        <article className="report">
          <header className="report-head">
            <div>
              <p className="eyebrow">Weekly status report</p>
              <h2>{report.client.name}</h2>
              <p className="muted">
                Week of {fmtDay(report.week_start)} – {fmtDay(report.week_end, true)}
              </p>
            </div>
            <p className="muted generated">
              Generated {new Date(report.generated_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          </header>

          <div className="report-stats">
            <div><strong>{report.summary.open_projects}</strong><span>Open projects</span></div>
            <div><strong>{report.summary.tasks_completed_this_week}</strong><span>Tasks completed this week</span></div>
            <div><strong>{report.summary.open_tasks}</strong><span>Tasks in progress / open</span></div>
            <div className={report.summary.overdue_tasks ? "warn" : ""}>
              <strong>{report.summary.overdue_tasks}</strong><span>Overdue</span>
            </div>
            <div><strong>{report.summary.hardware_outstanding}</strong><span>Hardware not yet delivered</span></div>
          </div>

          {report.projects.length === 0 && (
            <p className="muted report-empty">No open projects or activity for {report.client.name} this week.</p>
          )}

          {report.projects.map((p) => {
            const pct = p.task_count ? Math.round((p.done_count / p.task_count) * 100) : 0;
            const hardware = p.tasks.flatMap((t) =>
              t.hardware_required ? t.hardware.map((h) => ({ ...h, task: t.title })) : []
            );
            return (
              <section className="report-project" key={p.id}>
                <div className="rp-head">
                  <h3>{p.name}</h3>
                  <span className={`status status-${p.status}`}>{STATUS_LABEL[p.status]}</span>
                </div>
                {p.description && <p className="rp-desc">{p.description}</p>}
                <div className="rp-progress">
                  <div className="bar"><div style={{ width: `${pct}%` }} /></div>
                  <span>{pct}% · {p.done_count} of {p.task_count} tasks complete</span>
                </div>

                {p.tasks.length > 0 && (
                  <table>
                    <thead>
                      <tr>
                        <th>Task</th><th>Assigned</th><th>Status</th><th>Due</th>
                        {includeNotes && <th>Notes</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {p.tasks.map((t) => (
                        <tr key={t.id} className={t.status === "done" ? "row-done" : ""}>
                          <td>
                            <div className="cell-title">{t.title}</div>
                            {t.description && <div className="cell-sub">{t.description}</div>}
                          </td>
                          <td>{t.assigned_to || "—"}</td>
                          <td>
                            <span className={`pill task-${t.status}`}>{TASK_STATUS_LABEL[t.status]}</span>
                            {t.completed_this_week && <div className="cell-sub">Completed this week</div>}
                          </td>
                          <td className={`nowrap ${dueState(t.due_date, t.status === "done")}`}>{t.due_date ? fmtDay(t.due_date) : "—"}</td>
                          {includeNotes && <td className="cell-sub">{t.notes || "—"}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {hardware.length > 0 && (
                  <>
                    <h4>Hardware</h4>
                    <table>
                      <thead>
                        <tr><th>Item</th><th>Qty</th><th>Status</th><th>Order #</th><th>Tracking</th></tr>
                      </thead>
                      <tbody>
                        {hardware.map((h) => (
                          <tr key={h.id}>
                            <td><div className="cell-title">{h.item}</div><div className="cell-sub">{h.task}</div></td>
                            <td>{h.quantity}</td>
                            <td><span className={`pill hw-${h.status}`}>{HARDWARE_STATUS_LABEL[h.status]}</span></td>
                            <td>{h.order_number || "—"}</td>
                            <td>{h.tracking_number ? `${h.carrier ? h.carrier + " " : ""}${h.tracking_number}` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}

                {p.activity.length > 0 && (
                  <>
                    <h4>This week's activity</h4>
                    <ul className="rp-activity">
                      {p.activity.map((a) => (
                        <li key={a.id}>
                          <span className="muted">{new Date(a.created_at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>
                          <span>{a.task_title && <strong>{a.task_title}: </strong>}{a.message}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            );
          })}
        </article>
      )}
    </div>
  );
}
