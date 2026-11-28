# Project Manager

A personal project management tool. React front end, Express API, and a Postgres database.

## What it does

**Projects and folders**
- A dashboard showing open projects, open tasks and overdue tasks, overall and per folder
- Folders: Citi Projects, Non-Citi Projects and Development Projects are created for you. Add more with the **+** next to "Folders".
- **New project** asks for a project title, folder, client, description and status. After you create a project, it opens so you can start adding tasks.

**Tasks** (open any project)
- Add a task at any time. Use the quick-add bar (title, due date, Enter), or **+ Add task** for every field.
- Change a due date right in the task list. Every change is logged ("Due date changed from Dec 12 to Dec 13").
- Each task has a description, assigned resources, notes and a status (To do, In progress, Blocked or Done).
- **Is any hardware required?** Answer Yes to list each item with its quantity, status (Needed, Ordered, Shipped or Delivered), order number, carrier and tracking number.
- An activity feed records everything that happens on the project.

**Weekly client report** (sidebar, then **Weekly reports**)
- Pick a client (Citi or Non-Citi) and a week (Monday to Sunday).
- The report shows every open project for that client, plus any project that was completed or changed that week. For each one you get progress, tasks with who's assigned and where they stand, hardware with order and tracking numbers, and that week's activity.
- **Download PDF** opens the print dialog with the PDF file name filled in. **Download Excel (CSV)** gives one row per task or hardware item.
- **Include task notes** lets you leave internal notes out of what you send.

**Clients** (sidebar, then **Clients**)
- Add, rename and delete clients. Every client shows its open and total projects and which folders default to it.
- A **Weekly report** button on each client opens that client's report.
- Names are unique regardless of case, so "Citi" and "citi" count as the same client.
- A client that still has projects can't be deleted until you move them to another client, so nothing gets orphaned.

A project's client defaults from its folder (Citi Projects → Citi, Non-Citi Projects → Non-Citi). You can change it per project, so a Development project can still be billed to Citi.

## Run it

You need Node 20 or later, plus either Docker or a local Postgres.

```bash
cd project-manager
npm install
cp .env.example .env      # change DATABASE_URL if you use your own Postgres
npm run db:up             # starts Postgres 16 in Docker (skip if you have your own)
npm run db:migrate        # creates or updates the tables; safe to run again
npm run dev               # API on :4000, UI on http://localhost:5173
```

To run it as a single server, use `npm run build && npm start`, then open http://localhost:4000.

If you're upgrading from the first version, `git pull` and run `npm run db:migrate`. Your existing projects are kept and get a client assigned from their folder.

## Data

Everything lives in plain Postgres tables: `clients`, `folders`, `projects`, `tasks`, `hardware_items` and `activity`. You can export it with standard tools:

```bash
pg_dump postgres://pm:pm@localhost:5432/project_manager > backup.sql
psql postgres://pm:pm@localhost:5432/project_manager -c "\copy tasks TO 'tasks.csv' CSV HEADER"
```

To change the schema, add a new numbered file in `db/` (for example `003_something.sql`) and run `npm run db:migrate`. Each file runs only once.

## Layout

```
db/                SQL migrations
server/index.ts    Express app
server/routes/     projects.ts, tasks.ts (incl. hardware), reports.ts
src/               React UI: App.tsx, components/, styles.css
```

| Endpoint | Purpose |
|---|---|
| `GET /api/summary` | Project and task counts |
| `GET/POST /api/clients`, `PATCH/DELETE /api/clients/:id` | Clients with project counts. Deleting is blocked while a client has projects. |
| `GET/POST /api/folders`, `DELETE /api/folders/:id` | Folders. Only empty folders can be deleted. |
| `GET /api/projects?folder=&client=&status=&q=` | List projects with task progress and next due date |
| `GET /api/projects/:id` | One project with its tasks, hardware and activity |
| `POST /api/projects`, `PATCH/DELETE /api/projects/:id` | Create, update and delete projects |
| `POST /api/projects/:id/tasks`, `PATCH/DELETE /api/tasks/:id` | Tasks. Send `hardware: [...]` to set the task's full hardware list. |
| `GET /api/reports/weekly?client=&week=YYYY-MM-DD` | Weekly client report (`week` can be any date in the week) |
