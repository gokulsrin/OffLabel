import type { Database } from '../db/connection.js';
import type { Note, InsertNote } from '../schema/notes.js';
import { insertNoteSchema } from '../schema/notes.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface NoteFilters {
  search?: string;
}

export function insertNote(db: Database, data: InsertNote, options?: InsertOptions): Note {
  return insertRow<InsertNote, Note>(db, 'notes', insertNoteSchema, data, options);
}

export function findNoteById(db: Database, id: string): Note | null {
  return findById<Note>(db, 'notes', id);
}

export function findNotes(db: Database, filters?: NoteFilters, options?: QueryOptions): Note[] {
  if (filters?.search) {
    const rows = db
      .prepare(
        `SELECT notes.* FROM notes
         JOIN fts_notes ON notes.rowid = fts_notes.rowid
         WHERE fts_notes MATCH ?
         ORDER BY rank
         LIMIT ?`,
      )
      .all(filters.search, options?.limit ?? 100) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      ...row,
      data: row.data != null ? JSON.parse(row.data as string) : null,
    })) as Note[];
  }
  return findMany<Note>(db, 'notes', undefined, options);
}

export function updateNote(db: Database, id: string, partial: Partial<Note>): Note {
  return updateRow<Note>(db, 'notes', id, partial as Record<string, unknown>);
}

export function removeNote(db: Database, id: string): boolean {
  return removeRow(db, 'notes', id);
}
