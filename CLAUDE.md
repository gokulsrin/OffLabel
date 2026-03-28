# OffLabel

Local-first health data platform. Unifies health data into SQLite, exposes to AI agents via MCP.

## Architecture

- npm workspaces monorepo: `packages/core`, `packages/mcp`, `packages/app`
- `ios/` is a separate Swift/SwiftUI project (not part of npm workspaces)
- SPEC.md is the source of truth for all architectural decisions
- PLAN.md has phased implementation details

## Build & Test

```bash
npm install                              # Install all workspaces
npm run build                            # Build core, then mcp
npm test                                 # Run all tests (Vitest)
npm test -- --workspace=@offlabel/core   # Test single package
```

## Code Style

- ESM everywhere (`"type": "module"` in all package.json files)
- TypeScript strict mode, Node16 module resolution
- Use `.js` extensions in import paths (required for ESM + Node16)
- Prefer `import type` for type-only imports
- Single quotes, semicolons, trailing commas (Prettier handles this)

## Data Model — 7 Primitives

events, interventions, results, conditions, notes, documents, people

Plus infrastructure: sources, tags, links, record_tags, audit_log, embeddings, profile (singleton)

Every record has: `id` (UUID), `source_id`, `created_at`, `created_by`, `data` (JSON extensibility column)

See @SPEC.md for full schema details.

## Database

- better-sqlite3 (synchronous, native module)
- WAL mode + foreign keys enabled on every connection
- Migrations are numbered `.sql` files in `packages/core/src/db/migrations/`
- Migration runner tracks applied migrations in `_migrations` table
- All writes go through audit logging

## Key Dependencies

| Package | What | Why |
|---------|------|-----|
| better-sqlite3 | SQLite bindings | Synchronous, fast, native |
| zod | Schema validation | Runtime type checking for all primitives |
| @modelcontextprotocol/sdk | MCP server | Official TS SDK |
| fast-xml-parser | Apple Health XML | SAX-mode streaming for multi-GB files |
| papaparse | CSV parsing | For CSV file ingestion |

## Naming Conventions

- Database tables: snake_case plural (`events`, `audit_log`, `record_tags`)
- Database columns: snake_case (`source_id`, `created_at`, `created_by`)
- TypeScript types: PascalCase matching table name singular (`Event`, `Intervention`, `Result`)
- Zod schemas: camelCase with Schema suffix (`eventSchema`, `interventionSchema`)
- Files: kebab-case (`apple-health.ts`, `db-query.ts`)

## Testing

- Vitest, run with `npm test`
- Use in-memory SQLite (`:memory:`) for all database tests
- Each test gets a fresh database — call the migration runner in beforeEach
- Test fixtures in `packages/core/test/fixtures/`

## Common Pitfalls

- better-sqlite3 is CJS but works with ESM via default import: `import Database from 'better-sqlite3'`
- SQL migration files must be copied to `dist/` after build (the `copy-migrations` script handles this)
- UUID generation: use `crypto.randomUUID()` (built into Node 19+)
- JSON columns store stringified JSON — parse on read, stringify on write
- The `data` column is for extensibility — don't put commonly-queried fields there
