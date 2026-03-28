import Database from 'better-sqlite3';
import type { Database as DatabaseType } from 'better-sqlite3';

export type Database = DatabaseType;

export function openDatabase(path: string = ':memory:'): Database {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}
