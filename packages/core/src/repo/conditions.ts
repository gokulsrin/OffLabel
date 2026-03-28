import type { Database } from '../db/connection.js';
import type { Condition, InsertCondition } from '../schema/conditions.js';
import { insertConditionSchema } from '../schema/conditions.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface ConditionFilters {
  name?: string;
  status?: string;
}

export function insertCondition(
  db: Database,
  data: InsertCondition,
  options?: InsertOptions,
): Condition {
  return insertRow<InsertCondition, Condition>(
    db,
    'conditions',
    insertConditionSchema,
    data,
    options,
  );
}

export function findConditionById(db: Database, id: string): Condition | null {
  return findById<Condition>(db, 'conditions', id);
}

export function findConditions(
  db: Database,
  filters?: ConditionFilters,
  options?: QueryOptions,
): Condition[] {
  return findMany<Condition>(db, 'conditions', filters as Record<string, unknown>, options);
}

export function updateCondition(
  db: Database,
  id: string,
  partial: Partial<Condition>,
): Condition {
  return updateRow<Condition>(db, 'conditions', id, partial as Record<string, unknown>);
}

export function removeCondition(db: Database, id: string): boolean {
  return removeRow(db, 'conditions', id);
}
