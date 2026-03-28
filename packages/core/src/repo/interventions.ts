import type { Database } from '../db/connection.js';
import type { Intervention, InsertIntervention } from '../schema/interventions.js';
import { insertInterventionSchema } from '../schema/interventions.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface InterventionFilters {
  name?: string;
  category?: string;
  active?: boolean;
}

export function insertIntervention(
  db: Database,
  data: InsertIntervention,
  options?: InsertOptions,
): Intervention {
  return insertRow<InsertIntervention, Intervention>(
    db,
    'interventions',
    insertInterventionSchema,
    data,
    options,
  );
}

export function findInterventionById(db: Database, id: string): Intervention | null {
  return findById<Intervention>(db, 'interventions', id);
}

export function findInterventions(
  db: Database,
  filters?: InterventionFilters,
  options?: QueryOptions,
): Intervention[] {
  const mapped: Record<string, unknown> = {};
  if (filters?.name) mapped.name = filters.name;
  if (filters?.category) mapped.category = filters.category;
  if (filters?.active !== undefined) mapped.active = filters.active ? 1 : 0;
  return findMany<Intervention>(db, 'interventions', mapped, options);
}

export function updateIntervention(
  db: Database,
  id: string,
  partial: Partial<Intervention>,
): Intervention {
  return updateRow<Intervention>(db, 'interventions', id, partial as Record<string, unknown>);
}

export function removeIntervention(db: Database, id: string): boolean {
  return removeRow(db, 'interventions', id);
}
