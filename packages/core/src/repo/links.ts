import { randomUUID } from 'node:crypto';
import type { Database } from '../db/connection.js';
import type { Link } from '../schema/links.js';
import { logAudit } from './audit.js';

export interface CreateLinkInput {
  fromType: string;
  fromId: string;
  toType: string;
  toId: string;
  relation?: string;
  data?: Record<string, unknown>;
}

function deserializeLink(row: Record<string, unknown>): Link {
  return {
    ...row,
    data: row.data != null ? JSON.parse(row.data as string) : null,
  } as Link;
}

export function createLink(
  db: Database,
  input: CreateLinkInput,
  options?: { createdBy?: string },
): Link {
  const id = randomUUID();
  const created_at = new Date().toISOString();

  db.prepare(
    `INSERT INTO links (id, from_type, from_id, to_type, to_id, relation, data, created_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.fromType,
    input.fromId,
    input.toType,
    input.toId,
    input.relation ?? null,
    input.data ? JSON.stringify(input.data) : null,
    created_at,
    options?.createdBy ?? null,
  );

  logAudit(db, { action: 'INSERT', tableName: 'links', recordId: id });

  const row = db.prepare('SELECT * FROM links WHERE id = ?').get(id) as Record<string, unknown>;
  return deserializeLink(row);
}

export function findLinksFrom(
  db: Database,
  fromType: string,
  fromId: string,
  relation?: string,
): Link[] {
  let sql = 'SELECT * FROM links WHERE from_type = ? AND from_id = ?';
  const params: unknown[] = [fromType, fromId];
  if (relation) {
    sql += ' AND relation = ?';
    params.push(relation);
  }
  sql += ' ORDER BY created_at DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(deserializeLink);
}

export function findLinksTo(
  db: Database,
  toType: string,
  toId: string,
  relation?: string,
): Link[] {
  let sql = 'SELECT * FROM links WHERE to_type = ? AND to_id = ?';
  const params: unknown[] = [toType, toId];
  if (relation) {
    sql += ' AND relation = ?';
    params.push(relation);
  }
  sql += ' ORDER BY created_at DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(deserializeLink);
}

export function removeLink(db: Database, id: string): boolean {
  const current = db.prepare('SELECT * FROM links WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!current) return false;

  db.prepare('DELETE FROM links WHERE id = ?').run(id);
  logAudit(db, {
    action: 'DELETE',
    tableName: 'links',
    recordId: id,
    previousState: deserializeLink(current),
  });
  return true;
}
