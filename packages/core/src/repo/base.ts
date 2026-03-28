import { randomUUID } from 'node:crypto';
import type { ZodType } from 'zod';
import type { Database } from '../db/connection.js';
import { logAudit } from './audit.js';

export const VALID_TABLES = [
  'events',
  'interventions',
  'results',
  'conditions',
  'notes',
  'documents',
  'people',
  'sources',
] as const;

export type TableName = (typeof VALID_TABLES)[number];

const JSON_COLUMNS: Record<string, string[]> = {
  events: ['data'],
  interventions: ['data'],
  results: ['data'],
  conditions: ['data'],
  notes: ['data'],
  documents: ['data'],
  people: ['data'],
  sources: ['config'],
};

const BOOLEAN_COLUMNS: Record<string, string[]> = {
  interventions: ['active'],
};

export interface QueryOptions {
  limit?: number;
  offset?: number;
  orderBy?: string;
  order?: 'ASC' | 'DESC';
}

export interface InsertOptions {
  createdBy?: string;
}

function assertValidTable(table: string): asserts table is TableName {
  if (!(VALID_TABLES as readonly string[]).includes(table)) {
    throw new Error(`Invalid table name: ${table}`);
  }
}

function serializeRow(table: string, data: Record<string, unknown>): Record<string, unknown> {
  const row = { ...data };
  for (const col of JSON_COLUMNS[table] ?? []) {
    if (col in row && row[col] != null) {
      row[col] = JSON.stringify(row[col]);
    }
  }
  for (const col of BOOLEAN_COLUMNS[table] ?? []) {
    if (col in row && typeof row[col] === 'boolean') {
      row[col] = row[col] ? 1 : 0;
    }
  }
  return row;
}

function deserializeRow<T>(table: string, row: Record<string, unknown>): T {
  const result = { ...row };
  for (const col of JSON_COLUMNS[table] ?? []) {
    if (col in result && result[col] != null) {
      result[col] = JSON.parse(result[col] as string);
    }
  }
  for (const col of BOOLEAN_COLUMNS[table] ?? []) {
    if (col in result) {
      result[col] = !!result[col];
    }
  }
  return result as T;
}

export function insertRow<TInsert, TFull>(
  db: Database,
  table: TableName,
  schema: ZodType,
  data: TInsert,
  options?: InsertOptions,
): TFull {
  assertValidTable(table);
  const validated = schema.parse(data) as Record<string, unknown>;

  const id = randomUUID();
  const created_at = new Date().toISOString();
  const created_by = options?.createdBy ?? validated.created_by ?? null;

  const row: Record<string, unknown> = {
    ...validated,
    id,
    created_at,
    created_by,
  };

  const serialized = serializeRow(table, row);
  const columns = Object.keys(serialized);
  const placeholders = columns.map(() => '?');
  const values = columns.map((c) => serialized[c] ?? null);

  db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`).run(
    ...values,
  );

  logAudit(db, {
    action: 'INSERT',
    tableName: table,
    recordId: id,
  });

  return findById<TFull>(db, table, id)!;
}

export function findById<T>(db: Database, table: TableName, id: string): T | null {
  assertValidTable(table);
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return deserializeRow<T>(table, row);
}

export function findMany<T>(
  db: Database,
  table: TableName,
  filters?: Record<string, unknown>,
  options?: QueryOptions,
): T[] {
  assertValidTable(table);

  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined) continue;

      if (key.endsWith('Gte')) {
        const col = key.slice(0, -3);
        whereClauses.push(`${col} >= ?`);
        params.push(value);
      } else if (key.endsWith('Lte')) {
        const col = key.slice(0, -3);
        whereClauses.push(`${col} <= ?`);
        params.push(value);
      } else {
        whereClauses.push(`${key} = ?`);
        params.push(value);
      }
    }
  }

  let sql = `SELECT * FROM ${table}`;
  if (whereClauses.length > 0) {
    sql += ` WHERE ${whereClauses.join(' AND ')}`;
  }

  const orderBy = options?.orderBy ?? 'created_at';
  const order = options?.order ?? 'DESC';
  sql += ` ORDER BY ${orderBy} ${order}`;

  if (options?.limit) {
    sql += ` LIMIT ?`;
    params.push(options.limit);
  }
  if (options?.offset) {
    sql += ` OFFSET ?`;
    params.push(options.offset);
  }

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((row) => deserializeRow<T>(table, row));
}

export function updateRow<T>(
  db: Database,
  table: TableName,
  id: string,
  partial: Record<string, unknown>,
): T {
  assertValidTable(table);

  const current = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!current) throw new Error(`Record not found: ${table}/${id}`);

  const serialized = serializeRow(table, partial);
  const entries = Object.entries(serialized).filter(([, v]) => v !== undefined);

  if (entries.length === 0) {
    return deserializeRow<T>(table, current);
  }

  const setClauses = entries.map(([key]) => `${key} = ?`);
  const values = entries.map(([, val]) => val ?? null);

  db.prepare(`UPDATE ${table} SET ${setClauses.join(', ')} WHERE id = ?`).run(...values, id);

  logAudit(db, {
    action: 'UPDATE',
    tableName: table,
    recordId: id,
    previousState: deserializeRow(table, current),
  });

  return findById<T>(db, table, id)!;
}

export function removeRow(db: Database, table: TableName, id: string): boolean {
  assertValidTable(table);

  const current = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!current) return false;

  db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);

  logAudit(db, {
    action: 'DELETE',
    tableName: table,
    recordId: id,
    previousState: deserializeRow(table, current),
  });

  return true;
}
