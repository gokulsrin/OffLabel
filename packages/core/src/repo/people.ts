import type { Database } from '../db/connection.js';
import type { Person, InsertPerson } from '../schema/people.js';
import { insertPersonSchema } from '../schema/people.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface PersonFilters {
  name?: string;
  role?: string;
}

export function insertPerson(db: Database, data: InsertPerson, options?: InsertOptions): Person {
  return insertRow<InsertPerson, Person>(db, 'people', insertPersonSchema, data, options);
}

export function findPersonById(db: Database, id: string): Person | null {
  return findById<Person>(db, 'people', id);
}

export function findPeople(
  db: Database,
  filters?: PersonFilters,
  options?: QueryOptions,
): Person[] {
  return findMany<Person>(db, 'people', filters as Record<string, unknown>, options);
}

export function updatePerson(db: Database, id: string, partial: Partial<Person>): Person {
  return updateRow<Person>(db, 'people', id, partial as Record<string, unknown>);
}

export function removePerson(db: Database, id: string): boolean {
  return removeRow(db, 'people', id);
}
