import { randomUUID } from 'node:crypto';
import type { Database } from '../db/connection.js';
import type { Tag } from '../schema/tags.js';

export function createTag(db: Database, name: string, color?: string): Tag {
  const id = randomUUID();
  db.prepare('INSERT INTO tags (id, name, color) VALUES (?, ?, ?)').run(id, name, color ?? null);
  return { id, name, color: color ?? null };
}

export function findTagByName(db: Database, name: string): Tag | null {
  return (db.prepare('SELECT * FROM tags WHERE name = ?').get(name) as Tag | undefined) ?? null;
}

export function findAllTags(db: Database): Tag[] {
  return db.prepare('SELECT * FROM tags ORDER BY name').all() as Tag[];
}

export function tagRecord(
  db: Database,
  tagId: string,
  recordType: string,
  recordId: string,
): void {
  db.prepare(
    'INSERT OR IGNORE INTO record_tags (tag_id, record_type, record_id) VALUES (?, ?, ?)',
  ).run(tagId, recordType, recordId);
}

export function untagRecord(
  db: Database,
  tagId: string,
  recordType: string,
  recordId: string,
): void {
  db.prepare(
    'DELETE FROM record_tags WHERE tag_id = ? AND record_type = ? AND record_id = ?',
  ).run(tagId, recordType, recordId);
}

export function findTagsForRecord(
  db: Database,
  recordType: string,
  recordId: string,
): Tag[] {
  return db
    .prepare(
      `SELECT tags.* FROM tags
       JOIN record_tags ON tags.id = record_tags.tag_id
       WHERE record_tags.record_type = ? AND record_tags.record_id = ?
       ORDER BY tags.name`,
    )
    .all(recordType, recordId) as Tag[];
}

export function findRecordsByTag(
  db: Database,
  tagId: string,
  recordType?: string,
): Array<{ record_type: string; record_id: string }> {
  if (recordType) {
    return db
      .prepare('SELECT record_type, record_id FROM record_tags WHERE tag_id = ? AND record_type = ?')
      .all(tagId, recordType) as Array<{ record_type: string; record_id: string }>;
  }
  return db
    .prepare('SELECT record_type, record_id FROM record_tags WHERE tag_id = ?')
    .all(tagId) as Array<{ record_type: string; record_id: string }>;
}
