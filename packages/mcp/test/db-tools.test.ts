import { describe, it, expect, beforeEach } from 'vitest';
import { openDatabase, migrate } from '@offlabel/core';
import type { Database } from '@offlabel/core';
import { getFullSchema } from '../src/helpers/schema-introspect.js';

let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
  migrate(db);
});

describe('schema introspection', () => {
  it('returns all tables', () => {
    const schema = getFullSchema(db);
    const names = schema.tables.map((t) => t.name);
    expect(names).toContain('events');
    expect(names).toContain('interventions');
    expect(names).toContain('results');
    expect(names).toContain('conditions');
    expect(names).toContain('notes');
    expect(names).toContain('documents');
    expect(names).toContain('people');
    expect(names).toContain('sources');
    expect(names).toContain('tags');
    expect(names).toContain('links');
    expect(names).toContain('audit_log');
    expect(names).toContain('embeddings');
  });

  it('returns columns for each table', () => {
    const schema = getFullSchema(db);
    const events = schema.tables.find((t) => t.name === 'events');
    expect(events).toBeDefined();
    const colNames = events!.columns.map((c) => c.name);
    expect(colNames).toContain('id');
    expect(colNames).toContain('timestamp');
    expect(colNames).toContain('type');
    expect(colNames).toContain('data');
  });

  it('returns indexes', () => {
    const schema = getFullSchema(db);
    const results = schema.tables.find((t) => t.name === 'results');
    expect(results!.indexes.length).toBeGreaterThan(0);
  });
});

describe('db_query behavior', () => {
  it('executes SELECT and returns rows', () => {
    db.prepare(
      "INSERT INTO events (id, timestamp, type, created_at) VALUES ('test-1', '2024-01-15', 'visit', datetime('now'))",
    ).run();

    const rows = db.prepare('SELECT * FROM events WHERE type = ?').all('visit');
    expect(rows).toHaveLength(1);
    expect((rows[0] as Record<string, unknown>).id).toBe('test-1');
  });

  it('detects reader vs writer statements', () => {
    const selectStmt = db.prepare('SELECT 1');
    expect(selectStmt.reader).toBe(true);

    const insertStmt = db.prepare(
      "INSERT INTO events (id, timestamp, created_at) VALUES (?, ?, datetime('now'))",
    );
    expect(insertStmt.reader).toBe(false);
  });
});

describe('db_execute behavior', () => {
  it('executes INSERT and returns changes', () => {
    const stmt = db.prepare(
      "INSERT INTO events (id, timestamp, type, created_at) VALUES (?, ?, ?, datetime('now'))",
    );
    const info = stmt.run('test-1', '2024-01-15', 'visit');
    expect(info.changes).toBe(1);
  });

  it('creates audit log entry via logAudit', async () => {
    const { logAudit } = await import('@offlabel/core');
    logAudit(db, { action: 'EXECUTE', tableName: 'raw_sql', sqlText: 'INSERT INTO events ...' });

    const entries = db.prepare('SELECT * FROM audit_log').all();
    expect(entries).toHaveLength(1);
    expect((entries[0] as Record<string, unknown>).action).toBe('EXECUTE');
  });
});

describe('db_explain behavior', () => {
  it('returns query plan', () => {
    const plan = db.prepare('EXPLAIN QUERY PLAN SELECT * FROM events WHERE timestamp > ?').all('2024-01-01');
    expect(plan.length).toBeGreaterThan(0);
  });
});
