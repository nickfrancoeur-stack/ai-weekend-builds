-- Folders group projects (Citi, Non-Citi, Development, ...)
CREATE TABLE IF NOT EXISTS folders (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  color       TEXT NOT NULL DEFAULT '#6366f1',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
  id           SERIAL PRIMARY KEY,
  folder_id    INTEGER NOT NULL REFERENCES folders(id) ON DELETE RESTRICT,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'active'
               CHECK (status IN ('active', 'on_hold', 'completed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS projects_folder_idx ON projects(folder_id);
CREATE INDEX IF NOT EXISTS projects_status_idx ON projects(status);

INSERT INTO folders (name, color, sort_order) VALUES
  ('Citi Projects',        '#2563eb', 1),
  ('Non-Citi Projects',    '#10b981', 2),
  ('Development Projects', '#f59e0b', 3)
ON CONFLICT (name) DO NOTHING;
