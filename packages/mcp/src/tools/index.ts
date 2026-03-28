import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Database } from '@offlabel/core';
import { registerDbTools } from './db.js';
import { registerSourcesTools } from './sources.js';
import { registerHealthTools } from './health.js';

export function registerAllTools(server: McpServer, db: Database): void {
  registerDbTools(server, db);
  registerSourcesTools(server, db);
  registerHealthTools(server, db);
}
