import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Database } from '@offlabel/core';
import {
  insertEvent,
  insertIntervention,
  insertResult,
  insertCondition,
  insertNote,
  insertDocument,
  insertPerson,
  findNotes,
  findDocuments,
  createTag,
  findTagByName,
  tagRecord,
  createLink,
} from '@offlabel/core';
import { textResult, errorResult } from '../helpers/response.js';

const PRIMITIVE_TABLES = [
  'events',
  'interventions',
  'results',
  'conditions',
  'notes',
  'documents',
  'people',
] as const;

type PrimitiveTable = (typeof PRIMITIVE_TABLES)[number];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inserters: Record<PrimitiveTable, (db: Database, data: any, opts?: any) => unknown> = {
  events: insertEvent,
  interventions: insertIntervention,
  results: insertResult,
  conditions: insertCondition,
  notes: insertNote,
  documents: insertDocument,
  people: insertPerson,
};

export function registerHealthTools(server: McpServer, db: Database): void {
  server.registerTool('health_insert', {
    description:
      'Insert a validated health record into any primitive table (events, interventions, results, conditions, notes, documents, people). Data is validated against the Zod schema before insertion.',
    inputSchema: z.object({
      table: z.enum(PRIMITIVE_TABLES).describe('Which table to insert into'),
      data: z.record(z.unknown()).describe('Record data (fields depend on the table — use db_schema to see columns)'),
    }),
  }, async ({ table, data }) => {
    try {
      const insert = inserters[table];
      const record = insert(db, data, { createdBy: 'mcp' });
      return textResult(record);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('health_tag', {
    description:
      'Tag a health record. Creates the tag if it does not exist, then attaches it to the specified record.',
    inputSchema: z.object({
      record_type: z.string().describe('Table name (events, interventions, results, etc.)'),
      record_id: z.string().describe('Record UUID'),
      tag_name: z.string().describe('Tag name (created if new)'),
      color: z.string().optional().describe('Tag color (hex, e.g., #ff0000)'),
    }),
  }, async ({ record_type, record_id, tag_name, color }) => {
    try {
      let tag = findTagByName(db, tag_name);
      if (!tag) {
        tag = createTag(db, tag_name, color);
      }
      tagRecord(db, tag.id, record_type, record_id);
      return textResult({ tag, tagged: { record_type, record_id } });
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('health_link', {
    description:
      'Create a typed link between two health records. Links power the graph view and backlinks.',
    inputSchema: z.object({
      from_type: z.string().describe('Source table name'),
      from_id: z.string().describe('Source record UUID'),
      to_type: z.string().describe('Target table name'),
      to_id: z.string().describe('Target record UUID'),
      relation: z.string().optional().describe('Relationship type (e.g., "prescribed", "monitors", "treats")'),
    }),
  }, async ({ from_type, from_id, to_type, to_id, relation }) => {
    try {
      const link = createLink(db, {
        fromType: from_type,
        fromId: from_id,
        toType: to_type,
        toId: to_id,
        relation,
      }, { createdBy: 'mcp' });
      return textResult(link);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('health_annotate', {
    description:
      'Attach a text annotation to any health record. Creates a note and links it to the target record.',
    inputSchema: z.object({
      record_type: z.string().describe('Table name of the record to annotate'),
      record_id: z.string().describe('UUID of the record to annotate'),
      text: z.string().describe('Annotation text'),
    }),
  }, async ({ record_type, record_id, text }) => {
    try {
      const note = insertNote(db, { body: text, title: 'Annotation' }, { createdBy: 'mcp' });
      const link = createLink(db, {
        fromType: record_type,
        fromId: record_id,
        toType: 'notes',
        toId: note.id,
        relation: 'annotation',
      }, { createdBy: 'mcp' });
      return textResult({ note, link });
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('health_timeline', {
    description:
      'Get all health records within a date range, merged across events, interventions, and results. Returns a chronological array.',
    inputSchema: z.object({
      start: z.string().describe('Start date (ISO 8601, e.g., 2024-01-01)'),
      end: z.string().describe('End date (ISO 8601, e.g., 2024-03-31)'),
    }),
  }, async ({ start, end }) => {
    try {
      const rows = db
        .prepare(
          `SELECT 'events' as _table, id, type as name, description, timestamp, data FROM events
             WHERE timestamp >= ? AND timestamp <= ?
           UNION ALL
           SELECT 'interventions', id, name, category, start_date, data FROM interventions
             WHERE start_date >= ? AND start_date <= ?
           UNION ALL
           SELECT 'results', id, name, category, timestamp, data FROM results
             WHERE timestamp >= ? AND timestamp <= ?
           ORDER BY timestamp ASC`,
        )
        .all(start, end, start, end, start, end) as Array<Record<string, unknown>>;

      const parsed = rows.map((row) => ({
        ...row,
        data: row.data != null ? JSON.parse(row.data as string) : null,
      }));
      return textResult(parsed);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('health_search', {
    description:
      'Full-text search across notes and documents. Uses FTS5 keyword matching — good for finding records by content.',
    inputSchema: z.object({
      query: z.string().describe('Search query (supports FTS5 syntax: AND, OR, NOT, "phrase")'),
    }),
  }, async ({ query }) => {
    try {
      const notes = findNotes(db, { search: query });
      const documents = findDocuments(db, { search: query });
      return textResult({ notes, documents });
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });
}
