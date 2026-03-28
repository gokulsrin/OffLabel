# @offlabel/core

Pure Node.js data layer. No UI, no Electron dependencies. Used by both the MCP server and the desktop app.

## Structure

```
src/
  db/
    connection.ts      # SQLite singleton, open/close, WAL + FK setup
    migrate.ts         # Migration runner, reads .sql files
    migrations/        # Numbered .sql files (001_init.sql, etc.)
  schema/              # Zod schemas + TypeScript types per primitive
  connectors/          # Wearable API connectors (Oura, Dexcom, WHOOP)
  ingestion/           # Apple Health XML parser
  index.ts             # Public barrel export
test/
  fixtures/            # Sample data files for testing
```

## Rules

- This package must have ZERO Electron/browser dependencies
- All database access goes through the connection module
- Every schema file exports: a Zod schema, the inferred TS type, and insert/query helpers
- Connectors implement the shared ConnectorInterface
- All SQL in migration files, not inline strings (except in query helpers)
