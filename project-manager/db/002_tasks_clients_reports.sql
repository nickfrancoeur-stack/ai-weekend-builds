-- Clients: who a project is for. Reports are generated per client.
CREATE TABLE IF NOT EXISTS clients (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO clients (name, sort_order) VALUES ('Citi', 1), ('Non-Citi', 2)
ON CONFLICT (name) DO NOTHING;

-- A folder can suggest a default client for new projects.
ALTER TABLE folders  ADD COLUMN IF NOT EXISTS client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL;

UPDATE folders SET client_id = (SELECT id FROM clients WHERE name = 'Citi')     WHERE name = 'Citi Projects';
UPDATE folders SET client_id = (SELECT id FROM clients WHERE name = 'Non-Citi') WHERE name = 'Non-Citi Projects';
UPDATE projects p SET client_id = f.client_id FROM folders f WHERE f.id = p.folder_id AND p.client_id IS NULL;

CREATE TABLE IF NOT EXISTS tasks (
  id                 SERIAL PRIMARY KEY,
  project_id         INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  description        TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'todo'
                     CHECK (status IN ('todo', 'in_progress', 'blocked', 'done')),
  due_date           DATE,
  assigned_to        TEXT NOT NULL DEFAULT '',
  notes              TEXT NOT NULL DEFAULT '',
  hardware_required  BOOLEAN NOT NULL DEFAULT false,
  completed_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_project_idx ON tasks(project_id);

CREATE TABLE IF NOT EXISTS hardware_items (
  id               SERIAL PRIMARY KEY,
  task_id          INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  item             TEXT NOT NULL,
  quantity         INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  order_number     TEXT NOT NULL DEFAULT '',
  tracking_number  TEXT NOT NULL DEFAULT '',
  carrier          TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'needed'
                   CHECK (status IN ('needed', 'ordered', 'shipped', 'delivered')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hardware_task_idx ON hardware_items(task_id);

-- Everything that happens, so a weekly report can show "what changed this week".
CREATE TABLE IF NOT EXISTS activity (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id     INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  message     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_project_time_idx ON activity(project_id, created_at);
