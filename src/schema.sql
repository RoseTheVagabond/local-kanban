-- Idempotent: safe to run on every startup (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS columns (
  id       SERIAL PRIMARY KEY,
  name     TEXT NOT NULL,
  position INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
  id          SERIAL PRIMARY KEY,
  -- Foreign key: a card belongs to a column. ON DELETE CASCADE removes cards with their column.
  column_id   INTEGER NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position    INTEGER NOT NULL,       -- order within the column (0 = top)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed default columns only when the table is empty
INSERT INTO columns (name, position)
SELECT v.name, v.position
FROM (VALUES ('To do', 0), ('In progress', 1), ('Done', 2)) AS v(name, position)
WHERE NOT EXISTS (SELECT 1 FROM columns);
