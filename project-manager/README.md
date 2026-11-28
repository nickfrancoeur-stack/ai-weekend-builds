# Project Manager

A personal project management tool. React front end, Express API, and a Postgres database.

**What it does now (phase 1)**
- Dashboard with your open project count, overall and per folder
- Folders: Citi Projects, Non-Citi Projects and Development Projects are created for you. Add more with the **+** next to "Folders".
- **New project** button: name, folder, description and status (Active, On hold or Completed)
- Edit, complete or reopen, and delete projects. Filter by Open, Completed or All, and search by name or description.

**Next (phase 2):** tasks, due dates and priorities inside each project.

## Run it

You need Node 20 or later, plus either Docker or a local Postgres.

```bash
cd project-manager
npm install
cp .env.example .env      # change DATABASE_URL if you use your own Postgres
npm run db:up             # starts Postgres 16 in Docker (skip if you have your own)
npm run db:migrate        # creates the tables and the three starter folders
npm run dev               # API on :4000, UI on http://localhost:5173
```

To run it as a single server, use `npm run build && npm start`, then open http://localhost:4000.

## Data

All your data lives in plain Postgres tables (`folders`, `projects`), so you can export it with standard tools:

```bash
pg_dump postgres://pm:pm@localhost:5432/project_manager > backup.sql
psql postgres://pm:pm@localhost:5432/project_manager -c "\copy projects TO 'projects.csv' CSV HEADER"
```

To change the schema, add a new numbered file in `db/` (for example `002_tasks.sql`) and run `npm run db:migrate`. Each file runs only once.

## Layout

```
db/          SQL migrations
server/      Express API (index.ts) and migration runner
src/         React UI: App.tsx, components/, styles.css
```

| Endpoint | Purpose |
|---|---|
| `GET /api/summary` | Open, active, on-hold, completed and total counts |
| `GET/POST /api/folders`, `PATCH/DELETE /api/folders/:id` | Folders. Only empty folders can be deleted. |
| `GET /api/projects?folder=&status=open\|active\|on_hold\|completed&q=` | List projects |
| `POST /api/projects`, `PATCH/DELETE /api/projects/:id` | Create, update and delete projects |
