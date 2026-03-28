import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Database } from '@offlabel/core';
import { logAudit } from '@offlabel/core';
import { getFullSchema } from '../helpers/schema-introspect.js';
import { textResult, errorResult } from '../helpers/response.js';

export function registerDbTools(server: McpServer, db: Database): void {
  server.registerTool('db_schema', {
    description:
      'Returns the full database schema: all tables, columns (name, type, nullable, default, primary key), and indexes. Use this to understand what data is available before writing queries.',
    inputSchema: z.object({}),
  }, async () => {
    try {
      const schema = getFullSchema(db);
      return textResult(schema);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('db_query', {
    description:
      'Execute a read-only SQL query (SELECT). Returns rows as JSON. Use this for any data retrieval. Params are positional (use ? placeholders).',
    inputSchema: z.object({
      sql: z.string().describe('SQL SELECT statement'),
      params: z.array(z.unknown()).optional().describe('Positional parameters for ? placeholders'),
    }),
  }, async ({ sql, params }) => {
    try {
      const stmt = db.prepare(sql);
      if (!stmt.reader) {
        return errorResult('db_query only accepts SELECT statements. Use db_execute for writes.');
      }
      const rows = stmt.all(...(params ?? []));
      return textResult(rows);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('db_execute', {
    description:
      'Execute a write SQL statement (INSERT, UPDATE, DELETE). Transactional and audited. Returns { changes, lastInsertRowid }. Use ? placeholders for params.',
    inputSchema: z.object({
      sql: z.string().describe('SQL write statement (INSERT, UPDATE, DELETE)'),
      params: z.array(z.unknown()).optional().describe('Positional parameters for ? placeholders'),
    }),
  }, async ({ sql, params }) => {
    try {
      const stmt = db.prepare(sql);
      if (stmt.reader) {
        return errorResult('db_execute only accepts write statements. Use db_query for SELECT.');
      }
      const run = db.transaction(() => {
        const info = stmt.run(...(params ?? []));
        logAudit(db, {
          action: 'EXECUTE',
          tableName: 'raw_sql',
          sqlText: sql,
        });
        return { changes: info.changes, lastInsertRowid: String(info.lastInsertRowid) };
      });
      const result = run();
      return textResult(result);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('db_explain', {
    description: 'Run EXPLAIN QUERY PLAN on a SQL statement for debugging query performance.',
    inputSchema: z.object({
      sql: z.string().describe('SQL statement to explain'),
    }),
  }, async ({ sql }) => {
    try {
      const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all();
      return textResult(plan);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });
}
