import type { Database } from '../db/connection.js';
import type { Source, InsertSource } from '../schema/sources.js';
import { insertSourceSchema } from '../schema/sources.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface SourceFilters {
  type?: string;
  sync_status?: string;
}

export function insertSource(db: Database, data: InsertSource, options?: InsertOptions): Source {
  return insertRow<InsertSource, Source>(db, 'sources', insertSourceSchema, data, options);
}

export function findSourceById(db: Database, id: string): Source | null {
  return findById<Source>(db, 'sources', id);
}

export function findSources(
  db: Database,
  filters?: SourceFilters,
  options?: QueryOptions,
): Source[] {
  return findMany<Source>(db, 'sources', filters as Record<string, unknown>, options);
}

export function findStaleSources(db: Database): Source[] {
  return findMany<Source>(db, 'sources', { sync_status: 'stale' });
}

export function updateSource(db: Database, id: string, partial: Partial<Source>): Source {
  return updateRow<Source>(db, 'sources', id, partial as Record<string, unknown>);
}

export function removeSource(db: Database, id: string): boolean {
  return removeRow(db, 'sources', id);
}
