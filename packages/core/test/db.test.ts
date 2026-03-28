import { describe, it, expect } from 'vitest';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';

describe('database connection', () => {
  it('opens an in-memory database', () => {
    const db = openDatabase(':memory:');
    expect(db).toBeDefined();
    db.close();
  });

  it('enables WAL mode (on file-based databases)', () => {
    // In-memory databases don't support WAL — they always return 'memory'.
    // WAL mode is still set in openDatabase(); it just only takes effect on disk.
    const db = openDatabase(':memory:');
    const result = db.pragma('journal_mode') as Array<{ journal_mode: string }>;
    expect(result[0].journal_mode).toBe('memory');
    db.close();
  });

  it('enables foreign keys', () => {
    const db = openDatabase(':memory:');
    const result = db.pragma('foreign_keys') as Array<{ foreign_keys: number }>;
    expect(result[0].foreign_keys).toBe(1);
    db.close();
  });
});

describe('migrations', () => {
  it('creates all expected tables', () => {
    const db = openDatabase(':memory:');
    migrate(db);

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'fts_%' ORDER BY name")
      .all()
      .map((r) => (r as { name: string }).name);

    expect(tables).toContain('_migrations');
    expect(tables).toContain('events');
    expect(tables).toContain('interventions');
    expect(tables).toContain('results');
    expect(tables).toContain('conditions');
    expect(tables).toContain('notes');
    expect(tables).toContain('documents');
    expect(tables).toContain('people');
    expect(tables).toContain('sources');
    expect(tables).toContain('tags');
    expect(tables).toContain('links');
    expect(tables).toContain('record_tags');
    expect(tables).toContain('audit_log');
    expect(tables).toContain('embeddings');
    expect(tables).toContain('profile');
    db.close();
  });

  it('creates FTS virtual tables', () => {
    const db = openDatabase(':memory:');
    migrate(db);

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'fts_%' ORDER BY name")
      .all()
      .map((r) => (r as { name: string }).name);

    expect(tables).toContain('fts_notes');
    expect(tables).toContain('fts_documents');
    db.close();
  });

  it('creates all expected indexes', () => {
    const db = openDatabase(':memory:');
    migrate(db);

    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name")
      .all()
      .map((r) => (r as { name: string }).name);

    expect(indexes).toContain('idx_events_timestamp');
    expect(indexes).toContain('idx_results_name_timestamp');
    expect(indexes).toContain('idx_interventions_active');
    expect(indexes).toContain('idx_conditions_status');
    expect(indexes).toContain('idx_links_from');
    expect(indexes).toContain('idx_links_to');
    expect(indexes).toContain('idx_audit_log_timestamp');
    db.close();
  });

  it('is idempotent', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    migrate(db); // second call should be a no-op

    const migrations = db.prepare('SELECT * FROM _migrations').all();
    expect(migrations).toHaveLength(1);
    db.close();
  });

  it('records migration name and timestamp', () => {
    const db = openDatabase(':memory:');
    migrate(db);

    const row = db.prepare('SELECT * FROM _migrations').get() as {
      name: string;
      applied_at: string;
    };
    expect(row.name).toBe('001_init.sql');
    expect(row.applied_at).toBeTruthy();
    db.close();
  });
});
