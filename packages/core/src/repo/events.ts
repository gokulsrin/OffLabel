import type { Database } from '../db/connection.js';
import type { Event, InsertEvent } from '../schema/events.js';
import { insertEventSchema } from '../schema/events.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface EventFilters {
  type?: string;
  timestampGte?: string;
  timestampLte?: string;
}

export function insertEvent(db: Database, data: InsertEvent, options?: InsertOptions): Event {
  return insertRow<InsertEvent, Event>(db, 'events', insertEventSchema, data, options);
}

export function findEventById(db: Database, id: string): Event | null {
  return findById<Event>(db, 'events', id);
}

export function findEvents(
  db: Database,
  filters?: EventFilters,
  options?: QueryOptions,
): Event[] {
  const mapped: Record<string, unknown> = {};
  if (filters?.type) mapped.type = filters.type;
  if (filters?.timestampGte) mapped.timestampGte = filters.timestampGte;
  if (filters?.timestampLte) mapped.timestampLte = filters.timestampLte;
  return findMany<Event>(db, 'events', mapped, { orderBy: 'timestamp', ...options });
}

export function updateEvent(db: Database, id: string, partial: Partial<Event>): Event {
  return updateRow<Event>(db, 'events', id, partial as Record<string, unknown>);
}

export function removeEvent(db: Database, id: string): boolean {
  return removeRow(db, 'events', id);
}
