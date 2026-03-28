import type { Database } from '../db/connection.js';
import type { Result, InsertResult } from '../schema/results.js';
import { insertResultSchema } from '../schema/results.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface ResultFilters {
  name?: string;
  category?: string;
  timestampGte?: string;
  timestampLte?: string;
}

export function insertResult(db: Database, data: InsertResult, options?: InsertOptions): Result {
  return insertRow<InsertResult, Result>(db, 'results', insertResultSchema, data, options);
}

export function findResultById(db: Database, id: string): Result | null {
  return findById<Result>(db, 'results', id);
}

export function findResults(
  db: Database,
  filters?: ResultFilters,
  options?: QueryOptions,
): Result[] {
  const mapped: Record<string, unknown> = {};
  if (filters?.name) mapped.name = filters.name;
  if (filters?.category) mapped.category = filters.category;
  if (filters?.timestampGte) mapped.timestampGte = filters.timestampGte;
  if (filters?.timestampLte) mapped.timestampLte = filters.timestampLte;
  return findMany<Result>(db, 'results', mapped, { orderBy: 'timestamp', ...options });
}

export function updateResult(db: Database, id: string, partial: Partial<Result>): Result {
  return updateRow<Result>(db, 'results', id, partial as Record<string, unknown>);
}

export function removeResult(db: Database, id: string): boolean {
  return removeRow(db, 'results', id);
}
