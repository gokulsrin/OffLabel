# OffLabel — Technical Spec (Phase 1)

---

## What This Is

A local-first desktop platform that unifies your health data into a single store and exposes it to AI agents via MCP. You own the data, you own the tools, nothing touches the cloud. Any MCP-compatible agent (Claude, GPT, open source models) can query, annotate, and analyze your health records.

The platform is deliberately agent-agnostic. It stores data and provides structure. Intelligence is external and swappable.

---

## Design Principles

1. **Local-first.** All data lives on the user's machine in SQLite. No accounts, no cloud sync, no telemetry.
2. **Agent-agnostic.** The platform doesn't embed AI. It exposes data and tools via MCP. Any agent that speaks MCP can be the brain.
3. **SQL-first.** Agents write SQL, not API calls. No fixed query surface to memorize or maintain — `db.query` and `db.execute` are the real interface.
4. **Minimal custom code.** Lean on agents to do work that would otherwise require dedicated parsers, connectors, or UI. Build infrastructure only where agents can't operate (e.g., streaming a 4GB XML file).
5. **Everything is audited and reversible.** Every write is logged with previous state. One-click undo.

---

## Data Model

Seven primitives for health data, plus infrastructure tables for organization and provenance.

### Core Primitives

| Primitive | Purpose | Lifecycle | Examples |
|-----------|---------|-----------|----------|
| **events** | Discrete occurrences | Point-in-time (+ optional end) | Diagnosis, surgery, ER visit, symptom episode, vaccine, workout session, sleep session |
| **interventions** | Everything you deliberately do to affect health | Schedule-based: start date, frequency, active/inactive | Metformin 500mg BID, creatine 5g daily, cold plunge 3min/45F daily, zone 2 cardio 3x/week, 16:8 fasting, red light therapy |
| **results** | Quantitative measurements | Time-series | Lab values (A1C, lipids), vitals (HR, BP), wearable streams (HRV, SpO2, sleep score, glucose), body comp, subjective scores (mood, energy), genomic variants |
| **conditions** | Ongoing diagnoses, chronic states, allergies | Persistent: diagnosed date, status (active/resolved/managed) | Type 2 diabetes, hypertension, ADHD, seasonal allergies, MTHFR variant |
| **notes** | Freeform text | Created/updated timestamps | Journal entries, appointment summaries, agent annotations, symptom logs |
| **documents** | File references + metadata | Immutable once imported | PDFs, images, EKG traces, clinical notes, scanned records |
| **people** | Providers, family members, specialists | Persistent | Dr. Smith (cardiologist), mother (family history), therapist |

**Why `interventions` instead of `pharmacology`:** Biohackers track substances and behavioral protocols as the same kind of thing — a deliberate action with parameters and a schedule. "I take creatine" and "I do cold plunges" have the same fields: name, category, parameters, frequency, start/end date. One table, broader categories: `substance` (drugs, supplements), `behavioral` (cold plunge, meditation, breathwork), `exercise` (zone 2, strength training), `dietary` (fasting, elimination diet), `device` (red light, sauna, TENS).

**Why `conditions`:** An ongoing diagnosis isn't an event (point-in-time) or a result (quantitative). It's a persistent state that links to everything — the interventions that treat it, the results that monitor it, the people who manage it. It's a hub node.

**Why `people`:** A doctor links to events (visits), interventions (prescriptions), results (ordered labs), documents (referral letters). Without a people table, the same provider's name is scattered as unlinked strings across records.

**What's NOT a primitive:** Sleep sessions (events + results + links), supplement stacks (tags on interventions), goals (notes or Phase 2 trial protocols), devices (sources table), microbiome/genomics (results with specific categories). The `data` JSON column, tags, and links handle the long tail.

### Infrastructure Tables

| Table | Purpose |
|-------|---------|
| **sources** | Data source registry — where the user's health data lives (see Ingestion) |
| **tags** | Freeform labels, attachable to any record |
| **links** | Typed edges connecting any record to any other record (`from_type, from_id → to_type, to_id, relation`) |
| **record_tags** | Join table: tag ↔ record |
| **audit_log** | Every write: agent_id, SQL, previous row state, timestamp |
| **embeddings** | Vector embeddings for semantic search — any record can be embedded (record_type, record_id, model, embedding BLOB) |
| **profile** | Singleton user demographics (DOB, sex, height, blood type, ethnicity) — contextualizes all health data interpretation. One row per database. |

### Hybrid Search (SQL + FTS + Vector)

Agents search health data using three complementary methods, just like how Claude Code uses grep for exact patterns and semantic understanding for broader context:

1. **SQL** — Structured queries on typed columns. "All HR results > 100 bpm in the last week." Exact, fast, the primary interface.
2. **FTS5** — Keyword text search over notes and documents. "Find notes mentioning 'irregular heartbeat'." Like grep over the text layer.
3. **Vector similarity** — Semantic search across all record types. "Find everything related to cardiovascular health." Discovers records that don't share keywords but share meaning — the hypertension condition, the metoprolol intervention, the chest pain event, the cardiologist, the ECG document.

The `embeddings` table stores vectors in a separate layer (not on each primitive table) because:
- **Results are too high-volume** — millions of wearable readings don't benefit from per-row embedding. Instead, embed *aggregated summaries* as notes linked to the result series.
- **Models change** — the `model` column tracks which embedding model produced each vector. Re-embed when you upgrade without touching data tables.
- **Selective** — embed notes and conditions always (high semantic value), embed events/interventions when they have meaningful text, never embed individual result rows.

When `sqlite-vec` is added (Phase 3), it enables k-NN vector search as a virtual table. Until then, the embeddings table is ready and waiting.

MCP `health.search(query)` will combine all three methods: FTS keyword match + vector similarity + optional SQL filters, merged and ranked.

### Analysis Notebooks

Agents don't just insert rows — they produce **compound work artifacts**: an HRV trend analysis with charts and statistical tests, an EKG interpretation with annotated traces, a trial progress report with endpoint visualizations. These should persist, be browseable, and be discoverable by future agents.

**Notebooks (`.ipynb`)** are the format. Stored as `documents` with `mime_type = 'application/x-ipynb+json'`. No new primitive — just first-class treatment in the UI and MCP tooling:

- **Agent creates a notebook** after any non-trivial analysis: code cells (Python/SQL), markdown narrative, cached outputs (charts, tables, statistics), conclusions
- **Linked to source data** — the notebook links to the results, interventions, conditions, etc. it analyzed. Shows up in their backlinks.
- **Discoverable** — agents call `analysis.list` to find previous work before starting new analysis. "Has anyone already analyzed my sleep data?" → find it, read it, build on it.
- **Browseable in UI** — rendered as Obsidian-style cards in a grid. Click into full view with code, outputs, and charts inline. No full Jupyter environment needed — just a rich reader with optional re-run.
- **Graph integration** — analysis nodes appear in the graph connected to the data they reference. Over time, the graph accumulates not just data but insight.

MCP tools:
- `analysis.create(title, description, cells[], linked_records[])` — agent creates a notebook
- `analysis.list(tags?, linked_to?, created_by?)` — agent discovers existing analyses
- `analysis.read(id)` — agent reads a previous analysis to build on it
- `analysis.append(id, cells[])` — agent extends an existing analysis

**This is what makes the platform a knowledge base, not just a data store.** Every agent interaction can leave behind a persistent, rich, linked analysis artifact. Over months, you accumulate a library of insight about your own health.

### Key Design Choices

- Every record has `id` (UUID), `source_id` (FK to sources), `created_at`, `created_by` (user vs. agent vs. model).
- Every record has a `data` JSON column for extensibility — structured fields cover the common case, `data` handles the long tail without schema migrations.
- `links` is the generic relationship table. Any record can link to any other record with a typed relation. This is what powers the graph view and backlinks.
- `results` handles both low-frequency data (quarterly lab draws) and high-frequency data (HR every 5 seconds). Time-series indexing on `(name, timestamp)`.
- `conditions` and `people` are hub nodes — they accumulate links over time and become the richest nodes in the graph.
- Analysis notebooks are the insight layer — agents leave behind rich, linked work artifacts that future agents and users can discover and build on.

---

## How Data Gets In

Four ingestion strategies, chosen based on the nature of the source.

### 1. Agent-Driven File Ingestion

**For:** PDFs, photos, small CSVs, FHIR bundles, clinical notes, insurance EOBs, scanned documents — any file a user can hand to an agent.

**How it works:** The user gives a file to their agent (`@file` in Claude, drag into chat, etc.) with context ("these are my labs from last Tuesday"). The agent reads the file, extracts structured data, and uses MCP tools (`health.insert`, `db.execute`) to insert into the correct primitives. `db.schema` tells the agent exactly what tables and fields exist.

**Why no custom parsers:** Agents are already good at reading PDFs, images, CSVs, and JSON. The user provides context. Our schema is simple. Building and maintaining dedicated parsers for every file format is unnecessary work when the agent handles it.

### 2. iOS Companion App (Apple Health Live Sync)

**For:** Continuous Apple Health data — HR, HRV, sleep, steps, SpO2, workouts, etc.

**Why a dedicated app:** HealthKit is iOS-only with no web API. Apple Health exports are one-time snapshots (and 500MB–4GB+). A companion app provides continuous, automatic sync. Open source, minimal, single purpose — just a pipe from HealthKit to the desktop.

**Architecture:**
- Swift/SwiftUI, HealthKit Background Delivery (~hourly wakes when new data arrives)
- Discovers desktop app via Bonjour/mDNS on the local network — zero configuration
- Delta sync via `HKAnchoredObjectQuery` — only sends new/modified/deleted samples
- Queues locally if desktop is unreachable, flushes on next connection

**Sync protocol:**
- Desktop app runs an HTTP server on a local port, advertised as `_offlabel._tcp`
- First-time pairing: 6-digit code displayed on desktop, entered once on iOS
- `POST /ingest/apple-health` → `{ dataType, samples[], anchor, deviceId, token }`
- Deduplication by HealthKit sample UUID

**iOS app UI (3 screens):** Connection status + pairing. Data type toggles. Sync log.

**Onboarding target: under 60 seconds.** Install both apps, pair via code, allow HealthKit, sync starts.

**Constraints:** Sync only when phone is unlocked + on same network. No cloud fallback by design.

**Built-in XML parser:** For users who don't want the iOS app, a one-time Apple Health XML import is available via a streaming SAX parser in the desktop app (the files are too large for agent context).

### 3. Wearable API Connectors (Built-In)

**For:** Oura, Dexcom, WHOOP, Fitbit, Withings — devices with clean REST APIs producing high-frequency data.

**Why built-in, not agent-driven:** These APIs produce data every few minutes. You need reliable, automatic, background sync — not an agent navigating a web dashboard. OAuth + JSON mapping is straightforward and stable.

**Shared interface:** Each connector implements `authenticate()`, `sync(since: Date)`, `disconnect()`. OAuth tokens encrypted at rest via Electron's safeStorage API. Auto-sync on configurable interval (default: 30 min).

**Launch targets:**

| Source | Data | Access |
|--------|------|--------|
| Oura | Sleep, readiness, HR, HRV, SpO2, temperature, activity | OAuth 2.0, open to individuals |
| Dexcom | Continuous glucose, events | OAuth 2.0, 5-user free tier |
| WHOOP | Recovery, strain, sleep, HR, workouts | OAuth 2.0, free (need device) |

**Fast follow:** Fitbit (Google API), Withings. **Requires workaround:** Garmin (needs business entity).

### 4. Agent-Driven Portal Extraction (EHR / Labs / Insurance)

**For:** MyChart (Epic), Quest Diagnostics, LabCorp, insurance claim portals — sources with no practical API path for indie developers.

**Why not FHIR:** The 21st Century Cures Act gives patients the right to their data. FHIR R4 + SMART on FHIR is the standard. But each hospital system must individually enable your app. Getting broad EHR access requires institutional relationships we don't have. Browser automation sidesteps this entirely.

**How it works:** The user's agent (Claude with computer use, an open source model with Playwright, etc.) logs into the portal as the user, navigates to the relevant pages, extracts data, and inserts it via MCP. The user handles MFA. Data changes infrequently (doctor visits, lab draws — a few times a year), so this doesn't need to be automated or high-frequency.

**What we provide — the knowledge layer:**

**Data Source Registry.** A table tracking everywhere the user has health data — not just what's been imported, but what *could* be collected. Their complete health data map.

Each entry: `id`, `name`, `type` (portal/api/device/file/ios-companion), `url`, `portal_type` (mychart/quest/labcorp/unknown), `data_types` available, `auth_method`, `last_synced`, `sync_status`, `notes`.

Populated during onboarding: "Where do you have health data?" Wearable connectors also register here — one unified view of all sources.

**Portal Navigation Guides.** Community-contributed, version-controlled docs that help agents navigate known portals efficiently. Stored in `docs/portal-guides/`, exposed via MCP.

Each guide: login URL, auth flow, step-by-step navigation hints ("Labs are under Menu → Test Results"), known gotchas ("MyChart paginates — check for 'Show More'"), data mapping hints ("column 1 = name, column 2 = value, column 3 = unit"), last verified date.

**Priority portals:** MyChart (Epic, ~38% of US hospitals), Quest Diagnostics, LabCorp, major insurance portals.

**Future:** Scheduled agents (e.g., Claude's scheduled tasks) can auto-trigger portal extraction on a recurring basis, using `sources.stale` to prioritize.

---

## MCP Interface

The MCP server runs as a standalone stdio process (`@offlabel/mcp`), spawned by any MCP client. It imports `@offlabel/core` and connects to the same SQLite database as the desktop app.

### Core Tools (the real interface)

| Tool | Purpose |
|------|---------|
| `db.schema` | Returns full database schema — tables, columns, types, indexes. This is how agents learn the data model. |
| `db.query` | Execute read-only SQL (SELECT). Returns rows as JSON. The primary read interface. |
| `db.execute` | Execute write SQL (INSERT, UPDATE, DELETE). Transactional. Logged to audit_log with previous row state. Reversible. |
| `db.explain` | Run EXPLAIN on a query for debugging. |

### Source Registry Tools

| Tool | Purpose |
|------|---------|
| `sources.list` | All registered data sources with sync status, data types, last synced. |
| `sources.add` | Register a new data source. |
| `sources.guide(portal_type)` | Returns navigation/extraction guide for a known portal. |
| `sources.update_sync(source_id, status, count)` | Agent reports back after extracting data from a source. |
| `sources.stale` | Returns sources overdue for sync. The agent's task list. |

### Convenience Tools (sugar over SQL)

| Tool | Purpose |
|------|---------|
| `health.insert` | Validated record creation with Zod schema checking. |
| `health.tag` | Tag a record. |
| `health.link` | Create a typed link between two records. |
| `health.annotate` | Attach a note to any record. |
| `health.timeline(start, end)` | Query all record types within a date range. |
| `health.search(query)` | Full-text search across notes and documents. |

### Analysis Tools

| Tool | Purpose |
|------|---------|
| `analysis.create(title, description, cells[], linked_records[])` | Create a notebook with code/markdown cells, link to source data. |
| `analysis.list(tags?, linked_to?, created_by?)` | Discover existing analyses. Agents check this before starting new work. |
| `analysis.read(id)` | Read a previous analysis — code, outputs, narrative. Build on prior work. |
| `analysis.append(id, cells[])` | Extend an existing analysis with new cells. |

Agents should create notebooks for any non-trivial analysis. This is how work persists between sessions — a future agent (or the same agent in a new conversation) can find and build on prior analyses instead of starting from scratch.

### Permissions & Safety

- **Per-agent permissions:** Config specifying which tables/columns each agent can read and write. Write access to core tables requires explicit grant.
- **Approval modes:** Auto-approve, batch-approve (review at end of session), or interactive (approve each write). Configurable per agent.
- **Audit log:** Every `db.execute` call logged with agent_id, timestamp, SQL, and previous row state.
- **One-click revert:** Any write can be undone from the desktop UI.

---

## Desktop UI

Electron + React + Tailwind. Obsidian-inspired: everything is a node, everything is linked, everything is searchable.

### Views

- **Analysis library.** Grid of notebook cards — title, description, author (which agent/user), creation date, linked data types, thumbnail of key visualization. Click into full rendered view: code cells, outputs, charts, markdown narrative. Filterable by tag, data type, agent. This is the primary way users browse accumulated insight.
- **Graph view.** All records as nodes, links as edges. Zoom from high-level (events ↔ interventions ↔ results ↔ conditions ↔ people) to individual records. Analysis notebooks appear as nodes connected to the data they reference. Click any node for detail.
- **Timeline view.** Chronological stream across all record types, filterable by source/type/tag. Wearable data as continuous lines, events and interventions overlaid. Analyses appear at their creation date.
- **Daily note.** Auto-generated daily summary: vitals, interventions taken, notes, events for that day. Users can annotate. Agents can enrich.
- **Backlinks.** Every record shows what links to it — a lab result shows the intervention it's tracking, the condition it monitors, the provider who ordered it, and the analyses that reference it.
- **Saved views.** Named, filterable collections (like Obsidian saved searches). Agents can create these too.
- **Agent activity feed.** What agents have done: analyses created, tags applied, links created, records inserted. One-click undo per action.

### Management

- **Source manager.** All data sources in one view: connected APIs, portals, iOS companion, manual imports. Sync status, record counts, last synced.
- **Permission manager.** Which agents have access, what they can read/write, pending approvals, revoke tokens.
- **Settings.** Data storage location, backup/export, approval mode preferences.

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Desktop shell | Electron (electron-forge) | Pure TS backend, proven ecosystem |
| Frontend | React + TypeScript + Tailwind | Peak agent-coding fluency |
| Local DB | better-sqlite3 | Synchronous, fast, native SQLite |
| Analytical queries | DuckDB (duckdb-node) | Columnar engine for time-series aggregations |
| MCP server | @modelcontextprotocol/sdk | Official SDK, first-class TypeScript |
| iOS companion | Swift + SwiftUI + HealthKit | Native HealthKit, Background Delivery, Bonjour |
| Schema validation | Zod | Runtime type validation for all primitives |
| Apple Health parser | fast-xml-parser (SAX mode) | Streaming parser for multi-GB XML files |
| Testing | Vitest | Fast, TS-native |

**TypeScript everywhere** except Swift for the iOS app. ~95% of codebase is one language. Performance is more than adequate — the app is I/O-bound, not compute-bound.

### Monorepo Structure

```
packages/
  core/     Data schema (Zod), SQLite store, wearable connectors, Apple Health parser
  mcp/      MCP server binary — imports core, connects via stdio
  app/      Electron + React desktop shell — imports core in main process
ios/        Swift/SwiftUI companion app
docs/
  portal-guides/   Agent navigation guides for known health portals
```

---

## Model Runtime (Phase 3 Preview)

Phase 1 doesn't include local model inference, but the architecture is designed to support it. Here's how it works when we get there.

### The Split

| Layer | Who does it | Why |
|-------|-------------|-----|
| **Orchestration** | Agent | Read model card, find data, choose converter, invoke model, interpret results, write back |
| **Data conversion** | Built-in infra (MCP tools) | Agents can't do binary/numerical data manipulation efficiently |
| **Inference** | Python subprocess (ONNX Runtime) | Run the actual model locally |
| **Interpretation + documentation** | Agent | Write structured results, create analysis notebook documenting the work |

### Data Converters (small, finite set)

| Converter | Input (from store) | Output (model-ready) | Used by |
|-----------|-------------------|---------------------|---------|
| `convert.ecg` | Document (EKG trace) | Array at specified sample rate + duration | EKG classifiers, arrhythmia detectors |
| `convert.image` | Document (DICOM, PNG, JPEG) | Tensor at specified resolution + normalization | CXR, dermatology, retinal, pathology |
| `convert.timeseries` | Results query (HR, glucose, HRV) | Windowed array at specified resample rate | Anomaly detection, trend analysis |
| `convert.text` | Notes/documents | Extracted plain text | Clinical NER, drug interaction, summarization |
| `convert.tabular` | Results query (lab panel) | Structured feature vector | Lab interpretation, risk scoring |

~5 converters total, not per model. A new EKG model uses the same `convert.ecg` with different parameters.

### Model Manifest

Each downloaded model gets a manifest (auto-generated from HuggingFace model card or community-written):

```json
{
  "id": "ecg-classifier-v3",
  "input": { "type": "ecg", "sample_rate": 250, "leads": 12, "duration_sec": 10 },
  "output": { "type": "classification", "labels": ["normal_sinus", "afib", "svt", "..."] },
  "runtime": "onnx",
  "size_mb": 45,
  "description": "12-lead ECG classification model, trained on PTB-XL"
}
```

The agent reads this to know what data to fetch, which converter to call, and how to interpret the output. The manifest is the glue between agent intelligence and model infrastructure.

### Agent Flow

```
1. Agent calls model.list → sees available models + their manifests
2. Agent calls db.query → finds relevant data in the store
3. Agent calls convert.ecg(document_id, sample_rate=250, duration=10)
   → infrastructure handles binary conversion
4. Agent calls model.run(model="ecg-classifier-v3", input=converted)
   → Python subprocess runs ONNX inference
5. Agent gets { label: "normal_sinus", confidence: 0.94 }
6. Agent calls db.execute → INSERT result with created_by="model:ecg-classifier-v3"
7. Agent calls analysis.create → documents the full analysis as a notebook:
   what model, what data, what output, what it means, annotated visualizations
```

Every model run produces both structured data (results) AND a human-readable analysis notebook. The audit trail is rich, not just "model X ran at time Y."

### Model Safety

- All model outputs carry confidence score + provenance (model id, version, timestamp)
- `created_by = "model:<model_id>"` on all records — always clear what's human vs. model-generated
- Configurable confidence thresholds — below threshold, results flagged for human review
- No output is ever framed as clinical diagnosis — always "computational analysis requiring human interpretation"

---

## What We're NOT Building

- **Custom parsers for every file format.** Agents handle PDFs, CSVs, FHIR, images. We only build what agents can't do (streaming 4GB XML).
- **An aggregator service.** No Terra, no middleware. Wearable connectors talk directly to source APIs. EHR extraction happens in the user's browser.
- **Embedded AI.** No bundled model, no prompt templates hardcoded into the app. The MCP interface is the contract. Bring your own agent.
- **Cloud infrastructure.** No servers, no accounts, no sync service. Local SQLite + local network. (Until Phase 4: federation.)
- **A mobile app that does everything.** The iOS companion is three screens: connect, toggle data types, view sync log. Analysis happens on the desktop.
- **Model-specific adapters.** ~5 data type converters handle all models. The agent reads the model manifest and orchestrates. No per-model code.

---

## Phase 1 Exit Criteria

A user can:
1. Install the desktop app and iOS companion
2. Pair them in under 60 seconds — Apple Health data starts syncing automatically
3. Connect their Oura ring via OAuth — sleep and HRV data auto-syncs
4. Hand a PDF of blood work to their agent — agent extracts labs and inserts them via MCP
5. Add "Stanford MyChart" to their source registry — agent reads the portal guide, opens a browser, extracts their medical records
6. Ask any MCP-connected agent: "What's my resting heart rate trend over the last 3 months?" — and get a correct answer
7. The agent produces an analysis notebook with charts and statistics — it persists in the analysis library for future reference
8. See all their data in the graph view, explore links between interventions and lab results, browse the timeline, click into analysis cards
9. Review everything agents have done in the activity feed, undo any action with one click
