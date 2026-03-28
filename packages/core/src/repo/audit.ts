import { randomUUID } from 'node:crypto';
import type { Database } from '../db/connection.js';

export interface AuditEntry {
  id: string;
  agent_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  sql_text: string | null;
  previous_state: Record<string, unknown> | null;
  timestamp: string;
}

export interface LogAuditInput {
  agentId?: string;
  action: string;
  tableName: string;
  recordId?: string;
  sqlText?: string;
  previousState?: Record<string, unknown>;
}

export function logAudit(db: Database, entry: LogAuditInput): void {
  db.prepare(
    `INSERT INTO audit_log (id, agent_id, action, table_name, record_id, sql_text, previous_state)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    entry.agentId ?? null,
    entry.action,
    entry.tableName,
    entry.recordId ?? null,
    entry.sqlText ?? null,
    entry.previousState ? JSON.stringify(entry.previousState) : null,
  );
}

export function queryAuditLog(
  db: Database,
  filters?: {
    tableName?: string;
    recordId?: string;
    agentId?: string;
    since?: string;
    limit?: number;
  },
): AuditEntry[] {
  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filters?.tableName) {
    whereClauses.push('table_name = ?');
    params.push(filters.tableName);
  }
  if (filters?.recordId) {
    whereClauses.push('record_id = ?');
    params.push(filters.recordId);
  }
  if (filters?.agentId) {
    whereClauses.push('agent_id = ?');
    params.push(filters.agentId);
  }
  if (filters?.since) {
    whereClauses.push('timestamp >= ?');
    params.push(filters.since);
  }

  let sql = 'SELECT * FROM audit_log';
  if (whereClauses.length > 0) {
    sql += ` WHERE ${whereClauses.join(' AND ')}`;
  }
  sql += ' ORDER BY timestamp DESC';

  if (filters?.limit) {
    sql += ' LIMIT ?';
    params.push(filters.limit);
  }

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    ...row,
    previous_state: row.previous_state ? JSON.parse(row.previous_state as string) : null,
  })) as AuditEntry[];
}

export function revertWrite(db: Database, auditEntryId: string): void {
  const entry = db.prepare('SELECT * FROM audit_log WHERE id = ?').get(auditEntryId) as
    | Record<string, unknown>
    | undefined;
  if (!entry) throw new Error(`Audit entry not found: ${auditEntryId}`);

  const action = entry.action as string;
  const tableName = entry.table_name as string;
  const recordId = entry.record_id as string;
  const previousState = entry.previous_state
    ? (JSON.parse(entry.previous_state as string) as Record<string, unknown>)
    : null;

  if (action === 'INSERT') {
    db.prepare(`DELETE FROM ${tableName} WHERE id = ?`).run(recordId);
  } else if (action === 'UPDATE' && previousState) {
    const columns = Object.keys(previousState).filter((k) => k !== 'id');
    const setClauses = columns.map((c) => `${c} = ?`);
    const values = columns.map((c) => {
      const v = previousState[c];
      return typeof v === 'object' && v !== null ? JSON.stringify(v) : v ?? null;
    });
    db.prepare(`UPDATE ${tableName} SET ${setClauses.join(', ')} WHERE id = ?`).run(
      ...values,
      recordId,
    );
  } else if (action === 'DELETE' && previousState) {
    const columns = Object.keys(previousState);
    const placeholders = columns.map(() => '?');
    const values = columns.map((c) => {
      const v = previousState[c];
      return typeof v === 'object' && v !== null ? JSON.stringify(v) : v ?? null;
    });
    db.prepare(
      `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`,
    ).run(...values);
  }

  logAudit(db, {
    action: 'REVERT',
    tableName,
    recordId,
    previousState: previousState ?? undefined,
  });
}
