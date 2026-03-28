#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { openDatabase, migrate } from '@offlabel/core';
import { registerAllTools } from './tools/index.js';

const dbPath = process.env.OFFLABEL_DB_PATH ?? './offlabel.db';
const db = openDatabase(dbPath);
migrate(db);

const server = new McpServer({
  name: 'offlabel',
  version: '0.1.0',
});

registerAllTools(server, db);

const transport = new StdioServerTransport();
await server.connect(transport);

console.error('OffLabel MCP server running on stdio');

process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  db.close();
  process.exit(0);
});
