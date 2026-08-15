-- LuxView Quote Software schema

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','dealer','customer')),
  dealer_id INTEGER REFERENCES users(id), -- for customers: which dealer they belong to
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quote_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  client_name TEXT,
  target_budget REAL NOT NULL DEFAULT 0,
  dealer_id INTEGER NOT NULL REFERENCES users(id),
  customer_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','won','lost')),
  terms TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS positions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  level TEXT NOT NULL,
  room TEXT NOT NULL,
  window_id TEXT NOT NULL,
  selected INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
  rev_index INTEGER NOT NULL,
  system TEXT, type TEXT, config TEXT,
  mullions INTEGER DEFAULT 0, transoms INTEGER DEFAULT 0,
  operation TEXT, glass TEXT, color TEXT,
  width REAL DEFAULT 0, height REAL DEFAULT 0,
  install REAL DEFAULT 0,
  dealer_cost REAL DEFAULT 0,
  customer_cost REAL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pricing_catalog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dealer_id INTEGER REFERENCES users(id), -- NULL = global catalog available to all dealers
  system TEXT NOT NULL,
  type TEXT NOT NULL,
  barcode TEXT,
  profile_lf_cost REAL NOT NULL DEFAULT 0,
  glass_sf_cost REAL NOT NULL DEFAULT 0,
  face REAL NOT NULL DEFAULT 2,
  depth REAL NOT NULL DEFAULT 3
);

CREATE INDEX IF NOT EXISTS idx_projects_dealer ON projects(dealer_id);
CREATE INDEX IF NOT EXISTS idx_projects_customer ON projects(customer_id);
CREATE INDEX IF NOT EXISTS idx_positions_project ON positions(project_id);
CREATE INDEX IF NOT EXISTS idx_revisions_position ON revisions(position_id);
