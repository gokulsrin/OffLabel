#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { openDatabase, migrate } from '@offlabel/core';
import { registerAllTools } from './tools/index.js';

const dbPath = process.env.OFFLABEL_DB_PATH ?? './offlabel.db';
const db = openDatabase(dbPath);
migrate(db);

const SERVER_INSTRUCTIONS = `
# OffLabel — Personal Health Data Platform

You have access to a local SQLite database containing the user's unified health data. All data is local, private, and audited.

## Data Model — 7 Primitives

| Table | What it stores | Key fields |
|-------|---------------|------------|
| events | Discrete occurrences (visits, surgeries, symptoms, workouts) | type, description, timestamp, end_timestamp |
| interventions | Everything the user does to affect health (drugs, supplements, cold plunge, exercise, fasting) | name, category (substance/behavioral/exercise/dietary/device), dose, unit, frequency, start_date, end_date, active |
| results | Quantitative measurements (labs, vitals, wearable data, subjective scores) | name, category, value, value_text, unit, reference_low, reference_high, timestamp |
| conditions | Ongoing diagnoses, chronic states, allergies | name, status (active/resolved/managed), severity, diagnosed_date |
| notes | Freeform text (journal entries, annotations, summaries) | title, body |
| documents | File references (PDFs, images, EKG traces) | filename, mime_type, size, path |
| people | Providers, family members, specialists | name, role (provider/family/self/other), specialty, relationship |

Every record has: id (UUID, auto-generated), source_id (FK to sources), created_at (auto), created_by, data (JSON extensibility column).

## Profile (User Demographics)

Singleton table with: date_of_birth, sex, height_cm, blood_type, ethnicity, data (JSON). Use profile_get to read it before interpreting results — reference ranges depend on age and sex.

## Infrastructure

- **tags**: Freeform labels on any record. Use health_tag to tag.
- **links**: Typed edges between any two records (from_type/from_id → to_type/to_id, with relation). Use health_link to connect records. This powers the graph view.
- **sources**: Data source registry — where the user's health data lives (portals, APIs, devices, files).
- **audit_log**: Every write is logged with previous state. Use db_query on audit_log to review agent actions.

## Common Workflows

**User gives you health data (file, text, screenshot):**
1. Extract structured data from the input
2. Use health_insert with the appropriate table and data
3. Link related records with health_link (e.g., link a lab result to the ordering doctor)
4. Tag with health_tag for easy retrieval

**User asks a question about their data:**
1. Read profile_get for demographic context (age, sex affect interpretation)
2. Use db_query with SQL to retrieve relevant records
3. Interpret in context of their conditions, interventions, and demographics

**User wants to explore connections:**
1. Use db_query to find links: SELECT * FROM links WHERE from_type = ? AND from_id = ?
2. Follow backlinks: SELECT * FROM links WHERE to_type = ? AND to_id = ?
3. Find tagged records: SELECT * FROM record_tags WHERE tag_id = ?

**User wants a timeline:**
1. Use health_timeline with start/end dates — returns events, interventions, and results merged chronologically

**User wants to search:**
1. Use health_search for FTS keyword search across notes and documents
2. Use db_query with SQL for structured queries (e.g., results by name and date range)

## Conventions

- Timestamps: ISO 8601 strings (e.g., "2024-01-15" or "2024-01-15T10:30:00Z")
- IDs: UUIDs, auto-generated on insert — never pass them in
- data column: JSON for extensibility. Use it for fields that don't have their own column.
- created_by: Set to identify who created the record (e.g., "user", "agent:claude", "model:ecg-v3")
- All writes are audited — every INSERT, UPDATE, DELETE is logged with previous state
- Use health_insert for validated inserts (preferred), db_execute for raw SQL when needed

## Tips

- Call db_schema if you need the exact column names and types
- results is the highest-volume table (wearable data). Filter by name and timestamp range.
- conditions and people are hub nodes — they link to many other records
- notes with FTS: health_search supports FTS5 syntax (AND, OR, NOT, "phrase matching")
- When inserting interventions, set active=true for current and active=false for past
- Link everything: the more links between records, the richer the graph
`.trim();

const server = new McpServer(
  {
    name: 'offlabel',
    version: '0.1.0',
  },
  {
    instructions: SERVER_INSTRUCTIONS,
  },
);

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
