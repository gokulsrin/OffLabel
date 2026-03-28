-- OffLabel schema v1: 7 primitives + infrastructure

-- Sources (must come first — other tables FK to it)
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('portal', 'api', 'device', 'file', 'ios-companion')),
  url TEXT,
  portal_type TEXT,
  data_types TEXT,
  auth_method TEXT,
  last_synced TEXT,
  sync_status TEXT DEFAULT 'never' CHECK (sync_status IN ('never', 'synced', 'stale', 'error')),
  record_count INTEGER DEFAULT 0,
  notes TEXT,
  config TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT
);

-- Events
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT REFERENCES sources(id),
  type TEXT,
  description TEXT,
  timestamp TEXT NOT NULL,
  end_timestamp TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  data TEXT
);

-- Interventions
CREATE TABLE IF NOT EXISTS interventions (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT REFERENCES sources(id),
  name TEXT NOT NULL,
  category TEXT CHECK (category IN ('substance', 'behavioral', 'exercise', 'dietary', 'device')),
  dose TEXT,
  unit TEXT,
  frequency TEXT,
  route TEXT,
  start_date TEXT,
  end_date TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  data TEXT
);

-- Results
CREATE TABLE IF NOT EXISTS results (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT REFERENCES sources(id),
  name TEXT NOT NULL,
  category TEXT,
  value REAL,
  value_text TEXT,
  unit TEXT,
  reference_low REAL,
  reference_high REAL,
  timestamp TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  data TEXT
);

-- Conditions
CREATE TABLE IF NOT EXISTS conditions (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT REFERENCES sources(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'managed')),
  severity TEXT,
  diagnosed_date TEXT,
  resolved_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  data TEXT
);

-- Notes
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT REFERENCES sources(id),
  title TEXT,
  body TEXT,
  updated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  data TEXT
);

-- Documents
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT REFERENCES sources(id),
  filename TEXT NOT NULL,
  mime_type TEXT,
  size INTEGER,
  path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  data TEXT
);

-- People
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT REFERENCES sources(id),
  name TEXT NOT NULL,
  role TEXT CHECK (role IN ('provider', 'family', 'self', 'other')),
  specialty TEXT,
  relationship TEXT,
  contact_info TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  data TEXT
);

-- Tags
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT UNIQUE NOT NULL,
  color TEXT
);

-- Links
CREATE TABLE IF NOT EXISTS links (
  id TEXT PRIMARY KEY NOT NULL,
  from_type TEXT NOT NULL,
  from_id TEXT NOT NULL,
  to_type TEXT NOT NULL,
  to_id TEXT NOT NULL,
  relation TEXT,
  data TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT
);

-- Record tags (join table)
CREATE TABLE IF NOT EXISTS record_tags (
  tag_id TEXT NOT NULL REFERENCES tags(id),
  record_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  PRIMARY KEY (tag_id, record_type, record_id)
);

-- Audit log
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY NOT NULL,
  agent_id TEXT,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT,
  sql_text TEXT,
  previous_state TEXT,
  timestamp TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Embeddings (vector search layer — generic, any record can be embedded)
CREATE TABLE IF NOT EXISTS embeddings (
  id TEXT PRIMARY KEY NOT NULL,
  record_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  model TEXT NOT NULL,
  embedding BLOB NOT NULL,
  text_content TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(record_type, record_id, model)
);

-- Profile (singleton — user demographics for contextualizing health data)
CREATE TABLE IF NOT EXISTS profile (
  id TEXT PRIMARY KEY NOT NULL DEFAULT 'default',
  date_of_birth TEXT,
  sex TEXT CHECK (sex IN ('male', 'female', 'other')),
  height_cm REAL,
  blood_type TEXT,
  ethnicity TEXT,
  data TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
CREATE INDEX IF NOT EXISTS idx_results_timestamp ON results(timestamp);
CREATE INDEX IF NOT EXISTS idx_results_name ON results(name);
CREATE INDEX IF NOT EXISTS idx_results_name_timestamp ON results(name, timestamp);
CREATE INDEX IF NOT EXISTS idx_interventions_name ON interventions(name);
CREATE INDEX IF NOT EXISTS idx_interventions_active ON interventions(active);
CREATE INDEX IF NOT EXISTS idx_conditions_status ON conditions(status);
CREATE INDEX IF NOT EXISTS idx_people_name ON people(name);
CREATE INDEX IF NOT EXISTS idx_people_role ON people(role);
CREATE INDEX IF NOT EXISTS idx_links_from ON links(from_type, from_id);
CREATE INDEX IF NOT EXISTS idx_links_to ON links(to_type, to_id);
CREATE INDEX IF NOT EXISTS idx_record_tags_record ON record_tags(record_type, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_sources_type ON sources(type);
CREATE INDEX IF NOT EXISTS idx_sources_sync_status ON sources(sync_status);
CREATE INDEX IF NOT EXISTS idx_embeddings_record ON embeddings(record_type, record_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_model ON embeddings(model);

-- Full-text search (FTS5 external content)
CREATE VIRTUAL TABLE IF NOT EXISTS fts_notes USING fts5(
  title,
  body,
  content='notes',
  content_rowid='rowid'
);

CREATE VIRTUAL TABLE IF NOT EXISTS fts_documents USING fts5(
  filename,
  content='documents',
  content_rowid='rowid'
);

-- FTS sync triggers for notes
CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
  INSERT INTO fts_notes(rowid, title, body)
  VALUES (new.rowid, new.title, new.body);
END;

CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
  INSERT INTO fts_notes(fts_notes, rowid, title, body)
  VALUES ('delete', old.rowid, old.title, old.body);
END;

CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
  INSERT INTO fts_notes(fts_notes, rowid, title, body)
  VALUES ('delete', old.rowid, old.title, old.body);
  INSERT INTO fts_notes(rowid, title, body)
  VALUES (new.rowid, new.title, new.body);
END;

-- FTS sync triggers for documents
CREATE TRIGGER IF NOT EXISTS documents_ai AFTER INSERT ON documents BEGIN
  INSERT INTO fts_documents(rowid, filename)
  VALUES (new.rowid, new.filename);
END;

CREATE TRIGGER IF NOT EXISTS documents_ad AFTER DELETE ON documents BEGIN
  INSERT INTO fts_documents(fts_documents, rowid, filename)
  VALUES ('delete', old.rowid, old.filename);
END;

CREATE TRIGGER IF NOT EXISTS documents_au AFTER UPDATE ON documents BEGIN
  INSERT INTO fts_documents(fts_documents, rowid, filename)
  VALUES ('delete', old.rowid, old.filename);
  INSERT INTO fts_documents(rowid, filename)
  VALUES (new.rowid, new.filename);
END;
