import type { Database } from '../db/connection.js';
import type { Document, InsertDocument } from '../schema/documents.js';
import { insertDocumentSchema } from '../schema/documents.js';
import { insertRow, findById, findMany, updateRow, removeRow } from './base.js';
import type { InsertOptions, QueryOptions } from './base.js';

export interface DocumentFilters {
  mime_type?: string;
  search?: string;
}

export function insertDocument(
  db: Database,
  data: InsertDocument,
  options?: InsertOptions,
): Document {
  return insertRow<InsertDocument, Document>(
    db,
    'documents',
    insertDocumentSchema,
    data,
    options,
  );
}

export function findDocumentById(db: Database, id: string): Document | null {
  return findById<Document>(db, 'documents', id);
}

export function findDocuments(
  db: Database,
  filters?: DocumentFilters,
  options?: QueryOptions,
): Document[] {
  if (filters?.search) {
    const rows = db
      .prepare(
        `SELECT documents.* FROM documents
         JOIN fts_documents ON documents.rowid = fts_documents.rowid
         WHERE fts_documents MATCH ?
         ORDER BY rank
         LIMIT ?`,
      )
      .all(filters.search, options?.limit ?? 100) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      ...row,
      data: row.data != null ? JSON.parse(row.data as string) : null,
    })) as Document[];
  }
  const mapped: Record<string, unknown> = {};
  if (filters?.mime_type) mapped.mime_type = filters.mime_type;
  return findMany<Document>(db, 'documents', mapped, options);
}

export function updateDocument(db: Database, id: string, partial: Partial<Document>): Document {
  return updateRow<Document>(db, 'documents', id, partial as Record<string, unknown>);
}

export function removeDocument(db: Database, id: string): boolean {
  return removeRow(db, 'documents', id);
}
