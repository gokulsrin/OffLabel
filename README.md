# OffLabel

**Your health data belongs to you. So should the tools to understand it.**

OffLabel is an open-source desktop platform for personal health data ownership, n-of-1 trials, and agent-powered health analysis. Import your data from any source, query it with any AI agent via MCP, run self-experiments with structured protocols, and — eventually — pool anonymized results with others.

> **Status: Pre-alpha.** Building in public.

---

## What It Does

- **Unified health data store.** Import from Apple Health, FHIR (Epic/Cerner patient portals), CSV, and more into a local SQLite database. Your data never leaves your machine.
- **MCP-native.** Any MCP-compatible agent (Claude, GPT, local models) can read, write, tag, link, and annotate your health records. The agent writes SQL — no fixed API to learn.
- **Structured trial protocols.** Define n-of-1 experiments with formal schemas: hypothesis, intervention, endpoints, safety thresholds, analysis plan. Hand the protocol to any agent to monitor progress or run analysis.
- **Local model inference.** Run open-source medical models (EKG interpretation, clinical NER, drug interactions) locally via a pluggable Python runtime. Models register as MCP tools automatically.
- **Federated shared trials.** Publish trial protocols to a P2P network. Others opt in. Anonymized aggregate results update in real-time with differential privacy. No central authority directs research.

---

## Architecture

```
┌─────────────────────────────────────────────┐
│  Desktop App (Electron + React)             │
│  Graph view · Timeline · Agent feed · UI    │
├─────────────────────────────────────────────┤
│  @offlabel/core                             │
│  Zod schemas · SQLite store · Connectors    │
├──────────────────┬──────────────────────────┤
│  MCP Server      │  Model Runtime (Phase 3) │
│  db.query        │  HuggingFace models      │
│  db.execute      │  ONNX inference           │
│  db.schema       │  Auto-registered tools   │
│  convenience     │                          │
│  tools           │                          │
└──────────────────┴──────────────────────────┘
         ▲                    ▲
         │                    │
   Any MCP client      Python subprocess
   (Claude, GPT,       (local models)
    Cursor, etc.)
```

**Monorepo packages:**
- `packages/core` — Data schema (Zod), SQLite store, ingestion connectors. Pure Node.
- `packages/mcp` — MCP server. Spawned as a stdio process by any MCP client.
- `packages/app` — Electron + React + Tailwind desktop shell.
- `ios/` — Companion iOS app (Swift/SwiftUI). Syncs Apple Health data to the desktop app over the local network via Bonjour. No cloud, no account — just install, pair with a 6-digit code, and data flows automatically.

---

## Data Model

Seven core primitives, plus tags, links, and sources:

| Primitive | What it stores | Examples |
|-----------|---------------|----------|
| **Events** | Discrete health occurrences | Diagnoses, surgeries, ER visits, symptom episodes, workouts, sleep sessions |
| **Interventions** | Everything you deliberately do to affect health | Metformin 500mg BID, creatine 5g daily, cold plunge 3min/45F, zone 2 cardio 3x/week, 16:8 fasting |
| **Results** | Quantitative measurements | Labs (A1C, lipids), vitals (HR, BP), wearable data (HRV, SpO2, sleep score, glucose), body comp, mood scores |
| **Conditions** | Ongoing diagnoses, chronic states | Type 2 diabetes, hypertension, ADHD, seasonal allergies |
| **People** | Providers, family members, specialists | Dr. Smith (cardiologist), mother (family history) |
| **Notes** | Freeform text | Journal entries, appointment notes, agent annotations |
| **Documents** | File references + metadata | PDFs, images, EKG traces, clinical notes |

**Links** connect any record to any other record. **Tags** are freeform labels on any record. **Sources** track where data came from. An **audit log** records every write with previous state for one-click revert.

---

## MCP Interface

The MCP server exposes a SQL-first interface. Agents write whatever queries the task requires — no fixed API to memorize.

**Core tools:**
- `db.schema` — Returns full database schema so agents understand what's available
- `db.query` — Execute read-only SQL (SELECT)
- `db.execute` — Execute write SQL (INSERT, UPDATE, DELETE). Transactional, audited, reversible.

**Convenience tools** (sugar over SQL to reduce token cost):
- `health.insert` — Validated record creation
- `health.tag`, `health.link`, `health.annotate` — Common operations
- `health.timeline` — Time-range queries across all types
- `health.search` — Full-text search

**Permission system:** Per-agent config specifying readable/writable tables. Write permissions to core tables require explicit grant. Configurable approval modes: auto-approve, batch-approve, or interactive.

---

## Roadmap

### Phase 1 — Local Store + MCP *(current)*
- [ ] Data primitive schema and local SQLite store
- [ ] File ingestion: agent-driven for most files (PDFs, CSVs, FHIR, images); built-in streaming parser for Apple Health XML (too large for agent context)
- [ ] iOS companion app: live Apple Health sync over local network (Bonjour, zero-config)
- [ ] Wearable API connectors: Oura, Dexcom, WHOOP (built-in OAuth, auto-syncing)
- [ ] Data source registry + portal navigation guides for agent-driven EHR extraction
- [ ] MCP server with `db.query`, `db.execute`, `db.schema`, `sources.*` tools
- [ ] Desktop UI: source management, data browsing, graph view, timeline, agent activity feed

### Phase 2 — Trial Protocols + Literature
- [ ] Structured trial protocol JSON schema
- [ ] PubMed/Semantic Scholar API clients for literature retrieval
- [ ] Trial protocols exposed via MCP
- [ ] Example agent prompts for protocol design

### Phase 3 — Model Runtime
- [ ] HuggingFace model registry integration
- [ ] Python subprocess runner for local inference (ONNX Runtime)
- [ ] Models auto-registered as MCP tools
- [ ] Agent orchestration: chain data reads → model invocations → structured writes

### Phase 4 — Federation & Shared Trials
- [ ] Shared trial publishing and discovery
- [ ] P2P network for anonymous data aggregation
- [ ] Real-time Bayesian meta-analysis across participants
- [ ] Differential privacy, k-anonymity, secure aggregation
- [ ] Trial marketplace UI

### Phase 5 — Sponsored Tiers
- [ ] Aggregate query access for commercial entities
- [ ] Observational cohort data licensing with platform-as-escrow
- [ ] Sponsored interventional trials with institutional CRO partnerships

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Desktop shell | Electron | Pure TS backend, proven ecosystem |
| Frontend | React + TypeScript + Tailwind | Peak model fluency, largest component ecosystem |
| Local DB | better-sqlite3 | Synchronous, fast, native SQLite bindings |
| Analytical queries | DuckDB | Columnar engine for time-series aggregations |
| MCP server | @modelcontextprotocol/sdk | Official SDK, first-class TypeScript |
| Schema validation | Zod | Runtime type validation for all data primitives |
| Ingestion | fast-xml-parser, papaparse | One language for all connectors |
| Model inference | Python subprocess (ONNX Runtime) | Contained dependency, only for ML |
| P2P (Phase 4) | libp2p-js or hyperswarm | JS-native P2P |
| Testing | Vitest | Fast, TS-native |

TypeScript everywhere. Models write TS better than any other language. Python only for ML inference.

---

## Contributing

This project is open source and we welcome contributions. Priority areas:

- Ingestion connectors for additional data sources
- MCP tool implementations
- Statistical methods for n-of-1 trial analysis
- Privacy-preserving aggregation protocols
- Desktop UI/UX

---

## License

[MIT](LICENSE)
