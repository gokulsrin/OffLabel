# OffLabel — Implementation Plan

---

## Phase 1: Local Store + MCP + Desktop UI

**Goal:** A working desktop app where you can import health data and query it through any MCP-compatible agent.

### 1.1 — Project Scaffolding
- Initialize Electron app with electron-forge
- Set up npm workspaces monorepo (app, core, mcp, ios packages)
- Shared TypeScript config (strict mode)
- CI/CD pipeline, ESLint, Prettier, Vitest for testing
- Local SQLite database initialization on first launch (better-sqlite3)

### 1.2 — Data Schema & Store
- Implement the seven core primitives (events, interventions, results, conditions, notes, documents, people) as TypeScript types + Zod schemas + SQLite tables
- Build a normalized ingestion interface: every connector outputs the same primitive types
- Tagging system and source tracking on all records
- Full-text search index over notes and documents
- Time-series optimized queries for results (wearable data = high volume)

### 1.3 — File Ingestion

**Agent-driven (most files):** For PDFs, photos, small CSVs, FHIR bundles, clinical notes, insurance EOBs, etc. — the user just gives the file to their agent (e.g. `@file` in Claude, drag into chat) with context ("these are my labs from last week"). The agent reads the file, extracts structured data, and uses MCP tools (`health.insert`, `db.execute`) to slot it into the right primitives. No custom parsers needed — `db.schema` tells the agent exactly what fields each primitive takes.

This works because:
- Agents are already good at reading PDFs, images, CSVs, and JSON
- The user provides the context the agent needs (what it is, when it's from)
- Our schema is simple enough that mapping is straightforward
- One-off files don't justify building and maintaining dedicated parsers

**Built-in parser (Apple Health XML only):** Apple Health exports are 500MB–4GB+, far too large for any agent's context window. This is the one file type that needs a streaming parser built into the app. User drops in the ZIP, the app parses it in the background using a SAX-style XML parser, maps `Record` elements to `results`/`events` primitives. Progress bar in the UI.

### 1.3b — iOS Companion App (Live Apple Health Sync)
The XML export is a one-time snapshot. For continuous sync, we build an open-source companion iOS app. Minimal, single purpose — just a pipe from HealthKit to your desktop.

**User onboarding (target: under 60 seconds):**
1. Open desktop app → it starts a local ingest server and advertises via Bonjour (`_offlabel._tcp`)
2. Install iOS app from App Store
3. Open iOS app → it auto-discovers the desktop app on the local network (no IP entry, no QR code, no account)
4. iOS app requests HealthKit permissions → user taps "Allow All" (or selects specific types)
5. Initial historical sync begins immediately. Done.

From this point on, sync is automatic whenever the phone is unlocked and on the same network.

**Architecture:**
- Swift/SwiftUI app using HealthKit
- On first launch: requests HealthKit permissions, performs a full historical sync
- Uses **HealthKit Background Delivery** to subscribe to data type changes (iOS wakes the app ~hourly when new samples arrive)
- Discovers the desktop app via **Bonjour/mDNS** on the local network — zero configuration
- Delta sync: tracks last-synced anchor per data type using `HKAnchoredObjectQuery`, only sends new/modified/deleted samples
- If desktop app is unreachable (user away from home), iOS app **queues data locally** (Core Data or SQLite) and flushes on next successful connection

**Sync protocol:**
- Desktop app (Electron main process) runs a lightweight HTTP server on a local port, advertised via Bonjour as `_offlabel._tcp`
- iOS app discovers the desktop app automatically using `NWBrowser` (Network framework)
- Pairing: first connection exchanges a shared secret (displayed as a 6-digit code on the desktop app, entered once on iOS). All subsequent requests are authenticated with this token.
- POST `/ingest/apple-health` with JSON payload: `{ dataType, samples[], anchor, deviceId, token }`
- Desktop app validates token, deduplicates (by HealthKit sample UUID), and inserts into the store
- Response includes the new anchor so iOS app knows where to resume

**Data types to sync:**
- Heart rate, resting heart rate, HRV, respiratory rate
- Sleep analysis (stages), SpO2
- Steps, active energy, distance, flights climbed
- Workouts (type, duration, energy, heart rate zones)
- Body measurements (weight, body fat)
- Blood pressure, blood glucose (if available)
- Mindful minutes, stand hours

**iOS app UI — intentionally minimal (3 screens):**
1. **Connection screen**: shows discovered desktop app name, connection status (green/red dot), last sync time. Pairing code entry on first use.
2. **Data types screen**: toggles for each HealthKit data type. Shows record count per type.
3. **Sync log screen**: recent sync events with timestamp, record count, any errors.

No data visualization, no agent interaction, no analysis. That's the desktop app's job.

**Key constraints:**
- iOS will not deliver HealthKit data while the phone is locked — sync happens when unlocked
- Background Delivery timing is at iOS's discretion (~hourly, not guaranteed)
- Only works when both devices are on the same local network (by design — data never touches the cloud)
- App must be on the App Store (or TestFlight) to use HealthKit entitlements
- HealthKit is not available on iPad — iPhone and Apple Watch only

**Future:** If users need sync away from home, we can add iCloud Drive as an optional fallback channel in a later phase. But local-only is the right default for a privacy-first platform.

### 1.3c — Wearable API Connectors (Built-In)
Wearables produce high-frequency, structured data from clean REST APIs. These need real connectors — reliable, automatic, no agent in the loop. We build these ourselves.

Each connector implements a shared `ConnectorInterface`: `authenticate()`, `sync(since: Date)`, `disconnect()`. OAuth tokens encrypted at rest via Electron's safeStorage API. Sync runs on a configurable interval (default: every 30 min when app is open).

**Tier 1 — Ship with Phase 1 (open APIs, individual developer access):**

| Source | Auth | Data | Notes |
|--------|------|------|-------|
| **Oura** | OAuth 2.0 | Sleep stages, readiness, HR, HRV, SpO2, temperature, activity | Most developer-friendly. 5,000 req/5 min. No entity requirement. |
| **Dexcom** | OAuth 2.0 | Continuous glucose (CGM) readings, calibrations, events | Free sandbox + 5-user Limited Access tier. Supports G6, G7, ONE+. |
| **WHOOP** | OAuth 2.0 | Recovery, strain, sleep, HR, workouts, body measurements | Requires owning a WHOOP device. API is free. |

**Tier 2 — Fast follow:**

| Source | Auth | Data | Notes |
|--------|------|------|-------|
| **Fitbit** | OAuth 2.0 | HR, sleep, steps, SpO2, stress, ECG, temperature | Google/Fitbit Web API. Free developer access. |
| **Withings** | OAuth 2.0 | Weight, body comp, BP, sleep, temperature, ECG | Good API, straightforward registration. |

**Tier 3 — Requires workaround:**

| Source | Auth | Data | Notes |
|--------|------|------|-------|
| **Garmin** | OAuth 2.0 | HR, HRV, sleep, stress, steps, SpO2, workouts, body battery | Official API requires business entity. Use unofficial `python-garminconnect` or incorporate the project and register. |

**Connector architecture:**
- Each connector lives in `packages/core/src/connectors/<source>.ts`
- Shared OAuth helper handles token exchange, refresh, and secure storage
- All connectors map source data → our seven primitives (events, interventions, results, conditions, notes, documents, people)
- Desktop UI: "Add Source" → pick provider → OAuth redirect → connected → auto-syncing

### 1.3d — Data Source Registry + Agent-Driven EHR Extraction

EHR portals (MyChart, Quest, LabCorp, insurance portals) are a different problem. The data changes infrequently (doctor visits, lab draws — a few times a year), and the "proper" API path (FHIR) has institutional gatekeeping that makes it impractical. Instead of building connectors for these, we provide the **knowledge layer** that enables any agent (Claude, open source models with browser tools) to extract data from any portal.

**Data Source Registry:**
A first-class concept in the store — not just "where did this data come from" (import history), but "where does this user HAVE data that could be collected" (their full health data map).

Each registry entry:
- `id`, `name` (e.g. "Stanford MyChart", "Quest Diagnostics", "Aetna")
- `type`: `portal` | `api` | `device` | `file` | `ios-companion`
- `url`: login URL for the portal
- `portal_type`: known portal template (e.g. `mychart`, `quest`, `labcorp`) or `unknown`
- `data_types`: what's available there (labs, meds, vitals, clinical notes, imaging, etc.)
- `auth_method`: `browser-login` | `oauth` | `api-key` | `manual-export`
- `last_synced`: when an agent last extracted data from this source
- `sync_status`: `never` | `synced` | `stale` | `error`
- `notes`: user-provided context ("this is my primary care doctor", "old records from before 2020")

The registry is populated during onboarding ("Where do you have health data?") and becomes the agent's task list. API-based wearable connectors (1.3c) also register here so the user has one unified view of all their data sources.

**Portal Navigation Guides:**
Community-contributed, version-controlled guides that help agents navigate known portals efficiently. Exposed via MCP so any connected agent can read them.

Each guide includes:
- Portal name, login URL, typical auth flow (password + MFA type)
- Step-by-step navigation hints: "Labs are under Menu → Test Results", "Meds are under Menu → Medications → Current & Past"
- Known gotchas: "MyChart paginates lab results — check for 'Show More' button", "Quest requires clicking into each result individually to see reference ranges"
- Data mapping hints: "The 'Test Results' table maps to our `results` primitive — name is column 1, value is column 2, unit is column 3, timestamp is the collection date"
- Last verified date (guides go stale as portals update their UI)

Stored as markdown/JSON in the repo under `docs/portal-guides/` and exposed via MCP: `sources.guide(portal_type)`.

**MCP tools for the registry:**
- `sources.list` — all registered data sources with sync status
- `sources.add` — register a new data source
- `sources.guide(portal_type)` — navigation/extraction guide for a known portal
- `sources.update_sync(source_id, status, record_count)` — agent reports back after extraction
- `sources.stale` — sources that haven't been synced recently (agent can prioritize)

**How it works in practice:**
1. User adds "Stanford MyChart" to their source registry during onboarding
2. User tells their agent: "Sync my health data" (or a scheduled agent triggers automatically)
3. Agent calls `sources.stale` → sees MyChart hasn't synced in 3 months
4. Agent calls `sources.guide('mychart')` → gets navigation tips and gotchas
5. Agent opens browser via Playwright, navigates to MyChart login, user handles MFA
6. Agent follows guide to extract labs, meds, clinical notes
7. Agent calls `db.execute` to insert records, `sources.update_sync` to mark source as synced

**Keeping guides current:**
- Community-contributed and version-controlled in the repo
- Scheduled agents can periodically verify guides still work and flag stale ones
- Users can submit corrections when an agent encounters a changed UI

**Known portal types to document first:**
- MyChart (Epic) — covers ~38% of US hospitals
- Quest Diagnostics — largest US lab network
- LabCorp — second largest US lab network
- Major insurance portals (Aetna, UnitedHealthcare, Cigna, Blue Cross)

### 1.4 — MCP Server
- Implement MCP server as a local process managed by the Electron app
- **Core tools (the real interface):**
  - `db.schema` — returns full database schema so agents understand what's available
  - `db.query` — execute arbitrary read-only SQL (SELECT). Primary read interface. No fixed query API — agents write whatever SQL the task requires.
  - `db.execute` — execute write SQL (INSERT, UPDATE, DELETE). Every call is transactional, audited, and reversible.
  - `db.explain` — run EXPLAIN on a query for debugging
- **Convenience tools (sugar over SQL):** higher-level helpers that reduce token cost for common operations — `health.insert` (validated record creation), `health.tag`, `health.link`, `health.annotate`, `health.timeline`, `health.search`. These generate and execute SQL under the hood.
- **Compound tools:** `health.extract_and_link` (parse document → insert structured records → link to source), `health.summarize_period` (generate + write summary for a date range). These combine model invocation + SQL into single calls.
- **Permission system at the SQL level:** per-agent config specifying which tables/columns are readable and writable. `db.execute` validates every statement against permissions before running.
- **Audit log**: every `db.execute` call is logged with agent_id, timestamp, SQL statement, and previous row state. One-click revert from the UI.
- **Approval modes**: configurable per-agent — auto-approve, batch-approve (review at end of session), or interactive (approve each write)
- Test against Claude Desktop and at least one other MCP client

### 1.5 — Desktop UI (v1)
- **Graph view**: all health records as nodes, relationships as edges. Zoom from high-level (events ↔ medications ↔ results) down to individual records. Click any node to see detail. Agents can create new links that appear here immediately.
- **Timeline view**: chronological stream of all records across types, filterable by source/type/tag. Interventions and events overlaid on continuous wearable data.
- **Daily note / journal view**: auto-generated daily summaries pulling together all data from that day — vitals, meds taken, notes, events. Users can annotate. Agents can enrich.
- **Backlinks**: every record shows what links to it. A lab result shows the medication it's associated with, the trial it's part of, the agent notes attached to it.
- **Saved views / collections**: named, filterable views of your data (like Obsidian's saved searches). Agents can create these too.
- **Agent activity feed**: see what agents have done — what they've tagged, linked, annotated — with one-click undo.
- Source management: connect/import data sources, see import status and record counts
- Permission manager: see which agents have access (read/write), revoke tokens, review pending approvals
- Settings: data storage location, backup/export, approval mode preferences

### Phase 1 Exit Criteria
A user can install the app, import an Apple Health export and a FHIR bundle, and then ask Claude "what's my resting heart rate trend over the last 3 months?" via MCP and get a correct answer. The agent can then tag, annotate, and link records, and the user can explore those connections in the graph view.

---

## Phase 2: Trial Protocol Schema + Literature

**Goal:** The platform stores structured trial protocols and literature as first-class data. Any agent can read a protocol via MCP and know exactly what to do — monitor data, check safety, run analysis, or generate code for another tool.

### 2.1 — Protocol Schema
- Define a structured JSON schema for trial protocols: hypothesis, intervention, endpoints (primary/secondary), baseline duration, intervention period, washout, confounders, safety thresholds, analysis plan, relevant literature references
- Protocol includes machine-readable instructions: SQL queries for checking progress, metric thresholds for safety alerts, statistical methods to use for analysis
- Protocol is a row in the `trials` table, fully accessible via `db.query` / MCP
- Validation via Zod: a protocol must be complete before a trial can move to "active" status

### 2.2 — Literature Integration
- PubMed API client (search + abstract retrieval, TypeScript)
- Semantic Scholar API client (full text where available, citation graph)
- Local caching of retrieved papers in the documents table, linked to trials
- Literature is just data in the store — any agent can query it via MCP

### 2.3 — Example Agent Prompts + Templates
- Ship example protocol templates for common trial types (supplement → sleep, exercise → HRV, diet → biomarker)
- Ship example agent prompts that show how to scope a trial:
  - "Here's the trial protocol schema. Here's the user's health record via MCP. Pull relevant literature and write a protocol."
  - "Here's an active trial protocol. Query the user's data for the last week and check adherence + safety thresholds."
  - "Here's a completed trial. Run the analysis plan described in the protocol and write results."
- These prompts work with Claude, GPT, Cursor, Claude Code, local models — anywhere
- The platform doesn't care which agent does the work. It provides the data and the structure.

### 2.4 — Trial UI
- Trial dashboard: list of trials (draft, active, complete), each linking to its protocol
- Protocol viewer: rendered protocol with references, endpoints, schedule
- Progress view: auto-generated from the protocol's SQL queries — shows metric trends, adherence, safety status
- "Open in agent" button: copies the protocol + relevant context to clipboard for pasting into any agent

### Phase 2 Exit Criteria
A user can create a trial, paste the protocol schema into Claude/GPT/Cursor, get back a literature-grounded protocol, save it to the platform, and then at any point hand the protocol to any agent to check progress or run analysis. The platform holds the data and structure; intelligence is external and swappable.

---

## Phase 3: Pluggable Model Runtime + Agent Orchestration

**Goal:** An orchestrator agent can discover, invoke, and chain specialized medical models against your local data — then write structured results and rich analysis notebooks back into your store. Your data never leaves your machine.

### 3.1 — Model Registry + Manifests
- Browse and search HuggingFace models filtered for medical/clinical tasks
- Model cards displayed in-app with descriptions, licenses, hardware requirements
- One-click download and local caching of model weights
- Each model gets a **manifest** (auto-generated from HuggingFace model card or community-written) declaring: input type + format parameters, output type + schema, runtime requirements, model provenance
- The manifest is the glue — the agent reads it to know what converter to call and how to interpret output

### 3.2 — Data Converters
Agents can't do binary/numerical data manipulation. We provide a small, finite set of converters as MCP tools:

| Converter | Input (from store) | Output (model-ready) | Used by |
|-----------|-------------------|---------------------|---------|
| `convert.ecg` | Document (EKG trace) | Array at specified sample rate + duration | EKG classifiers, arrhythmia detectors |
| `convert.image` | Document (DICOM, PNG, JPEG) | Tensor at specified resolution + normalization | CXR, dermatology, retinal, pathology |
| `convert.timeseries` | Results query (HR, glucose, HRV) | Windowed array at specified resample rate | Anomaly detection, trend analysis |
| `convert.text` | Notes/documents | Extracted plain text | Clinical NER, drug interaction, summarization |
| `convert.tabular` | Results query (lab panel) | Structured feature vector | Lab interpretation, risk scoring |

~5 converters total, not per model. A new EKG model from HuggingFace uses the same `convert.ecg` with different parameters (sample rate, lead count, window duration). The converter set grows slowly as genuinely new input modalities appear.

### 3.3 — Local Inference Runtime
- Python subprocess manager: spawns and manages Python processes for model inference
- Standardized input/output JSON interface between TS app and Python runner
- ONNX Runtime as primary inference backend (broad model support, CPU + GPU)
- GPU detection and fallback to CPU
- Resource management: memory limits, process pooling, cleanup
- Batch inference support for processing many records at once

### 3.4 — Model → MCP Bridge
- Each downloaded model is automatically registered as an MCP tool
- MCP tool surface: `model.list` (available models + manifests), `model.run` (invoke), `model.run_batch` (batch invoke)
- Agent reads the manifest to understand input/output contract, calls the appropriate converter, invokes the model

### 3.5 — Agent Orchestration Pattern
The orchestrator agent (Claude, GPT, a local LLM — whatever speaks MCP) becomes a **reasoning layer** that chains data reads, conversions, model invocations, and data writes:

**EKG interpretation:**
1. Agent calls `model.list` → sees `ecg-classifier-v3` with manifest: `{ input: ecg, sample_rate: 250, leads: 12 }`
2. Agent calls `db.query` → finds EKG documents in the store
3. Agent calls `convert.ecg(document_id, sample_rate=250, duration=10)` → infra handles binary conversion
4. Agent calls `model.run(model=ecg-classifier-v3, input=converted)` → `{ label: "normal_sinus", confidence: 0.94 }`
5. Agent calls `db.execute` → INSERT result with `created_by="model:ecg-classifier-v3"`
6. Agent calls `analysis.create` → produces a notebook documenting: model used, input data, raw output, interpretation, annotated EKG visualization
7. Structured result linked to source document, analysis notebook linked to both. Browseable in graph view.

**Bulk clinical note processing:**
1. Agent queries 50 clinical notes from documents
2. Agent calls `convert.text` for each → plain text extraction
3. Agent calls `model.run_batch(model=clinical-ner, inputs=[...])` → extracts entities from all notes
4. Agent inserts structured events, interventions, conditions, and results extracted from each note
5. Agent creates links connecting each extraction to its source document
6. Agent calls `analysis.create` → summary notebook: what was processed, entity counts, notable findings, links to all extracted records
7. Unstructured note archive → structured, queryable, linked graph + documented analysis

The orchestrator doesn't need to be hardcoded. Any agent with MCP access can compose these workflows. A user can just say "analyze my EKGs" and the agent figures out the pipeline by reading model manifests and converter capabilities.

### 3.6 — Model Safety & Confidence
- All model outputs carry confidence score + provenance (model id, version, timestamp)
- `created_by = "model:<model_id>"` on all records — always clear what's human vs. model-generated
- Configurable confidence thresholds: below threshold, results flagged for human review rather than auto-written
- No model output is ever presented as clinical diagnosis — always "computational analysis requiring human interpretation"
- Every model run produces an analysis notebook — the audit trail is rich and human-readable, not just a log entry

### Phase 3 Exit Criteria
A user imports an EKG trace and 30 clinical notes. An orchestrator agent discovers the appropriate models via manifests, calls the right converters, runs inference locally, writes structured results linked to source documents, and produces analysis notebooks documenting each step. The user can explore the enriched graph in the UI and click into any analysis card to see the full work. All local, all audited, all reversible.

---

## Phase 4: Federation — Shared Trials & Anonymous Data Network

**Goal:** Users can publish trial protocols to the network, others can opt in, and anonymized aggregate results update in real-time. No central authority directs research — it's individuals collectively self-experimenting and pooling outcomes.

### 4.1 — Shared Trial Protocol
- **Publish**: a user publishes their local trial protocol to the federation layer. The protocol is read-only once shared.
- **Discovery**: other users browse open shared trials, filterable by intervention type, relevant metrics, participant count. The platform highlights trials the user is already eligible for: "You track sleep and HRV and you started creatine 3 weeks ago — 47 people are studying exactly this."
- **Opt-in**: the platform checks local data against protocol requirements (correct metrics, sufficient baseline, no contraindications). If eligible, anonymized data contributes to the aggregate.
- **No direction**: the trial creator doesn't tell anyone to do anything. They defined a protocol. Other people independently decided to follow it and share anonymized results. Collective self-experimentation, not directed research.

### 4.2 — Privacy Layer
- Differential privacy: calibrated noise injection on shared data
- k-anonymity: minimum group sizes for any query result
- Formal privacy budget tracking per user
- Secure aggregation: individual nodes compute locally, contribute encrypted partial results, no raw data leaves any machine
- Audit log of all data shared externally, viewable in the app

### 4.3 — P2P Network
- Peer discovery (libp2p-js or lightweight relay, TBD based on scale requirements)
- Shared trial coordination: protocol distribution, participant counting, aggregate result computation
- Resilient to node churn (aggregate results degrade gracefully, update when nodes come back)
- Protocol versioning: if a trial protocol needs amendment, it forks into a new trial

### 4.4 — Aggregate Analysis
- Real-time Bayesian meta-analysis as participants join and contribute data
- Demographic subgroup analysis (age ranges, sex, BMI brackets — only if anonymity thresholds are met)
- Effect size estimates with credible intervals, updated continuously
- Comparison to published literature effect sizes
- All analysis results exposed via MCP

### 4.5 — Reciprocal Access & Incentives
- Share-to-access: contribute data → unlock query access to the network
- Tiered access: more sharing = richer queries
- Protocol quality signals: participant count, completion rate, protocol completeness score, community upvotes
- Anti-gaming: minimum data quality thresholds, anomaly detection on contributed data

### 4.6 — Federation UI
- **Trial marketplace**: browse open shared trials, see participant count, aggregate results preview, eligibility check
- **My shared trials**: trials the user has joined, contribution status, aggregate results
- **Create & publish**: publish a local trial to the network (review protocol, confirm sharing scope, publish)
- **Sharing dashboard**: what data you're sharing, your access tier, privacy budget remaining
- **Population explorer**: general anonymous queries against the network

### Phase 4 Exit Criteria
50+ users have published shared trials. A trial studying creatine and sleep has 100+ participants. A new user joins, sees the trial, opts in, and immediately sees aggregate results showing a statistically meaningful effect with demographic subgroups. Their agent can query "how does my response compare to the population average?" via MCP.

---

## Phase 5: Sponsored Tiers

**Goal:** Commercial entities can pay to access aggregate data or sponsor trials, creating a revenue stream for the platform and its users.

### 5.1 — Aggregate Query Access
- Companies pay to run statistical queries against the anonymous pool
- No individual data moves — sponsors get aggregate results only
- Payment funds platform development and earns contributing users premium access

### 5.2 — Observational Cohort Access
- Companies pay for de-identified longitudinal datasets from users who opt in
- Platform-as-escrow: users KYC with the platform once, sponsors never learn user identity
- Requires proper de-identification (HIPAA Safe Harbor or Expert Determination)
- Data use agreements between sponsor and platform

### 5.3 — Sponsored Interventional Trials
- A company funds a trial and recruits users to follow a specific protocol
- This is human subjects research: requires IRB approval, informed consent, adverse event reporting
- Platform acts as decentralized CRO in partnership with existing institutions
- Long-term vision, not near-term

### Legal Framing
- **Shared trials (Phase 4)**: collective self-experimentation. No researcher, no subjects. Platform facilitates self-tracking and provides statistical tools.
- **Aggregate queries (5.1)**: anonymized statistical access. Not individual health data.
- **Observational cohorts (5.2)**: data licensing. Users license access to data they independently collected. Platform handles de-identification and escrow.
- **Sponsored interventional (5.3)**: formal human subjects research. Full regulatory compliance required.

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Desktop shell | Electron (electron-forge) | Pure TS backend, no Rust friction, proven ecosystem |
| Frontend | React + TypeScript + Tailwind | Peak model fluency, largest component ecosystem |
| Local DB | better-sqlite3 | Synchronous, fast, native SQLite bindings |
| Analytical queries | DuckDB (duckdb-node) | Columnar engine for time-series aggregations |
| Vector store | vectra or sqlite-vec | Stay in TS; swap for Rust native module if needed |
| MCP server | @modelcontextprotocol/sdk | Official SDK, first-class TypeScript |
| iOS companion | Swift + SwiftUI + HealthKit | Native HealthKit access, Background Delivery, Bonjour sync |
| Ingestion | fast-xml-parser, papaparse | One language for all connectors |
| Schema validation | Zod | Runtime type validation for all primitives and protocols |
| Model inference | Python subprocess (ONNX Runtime) | Contained dependency, only for ML |
| P2P (Phase 4) | libp2p-js or hyperswarm | JS-native P2P |
| Testing | Vitest | Fast, TS-native |

**TypeScript everywhere** (except where platform requires otherwise). The entire codebase is one language for 90% of the code, with Swift for the iOS companion app and Python only for ML inference. Performance is more than adequate — this app is I/O-bound, not compute-bound.

---

## Open Questions

- **Data primitive completeness**: Seven primitives (events, interventions, results, conditions, notes, documents, people) cover the common case. Genomics, microbiome, and subjective scores fit in `results` with specific categories. The `data` JSON column handles the long tail. Revisit if something consistently needs structured fields that JSON can't serve.
- **Garmin access**: Official API requires a business entity. Options: incorporate the project, use the unofficial `python-garminconnect` library (fragile), or wait until the project has an entity. Not a blocker — Oura/WHOOP/Dexcom cover the initial launch.
- **Embedding model**: Train from scratch on health data, or fine-tune an existing general-purpose embedding model?
- **P2P vs. relay**: Full P2P is more decentralized but harder (NAT, firewalls). A lightweight relay/coordinator server is simpler but introduces a semi-central point. Hybrid?
- **Regulatory**: At what point does this become a medical device or regulated software?
- **Identity in federation**: How do participants authenticate to the network without revealing identity?
- **Naming**: "OpenTrials" may conflict with OpenTrials.net (clinical trial transparency project).

---

## Milestones

| Milestone | Target | Deliverable |
|-----------|--------|-------------|
| M1: Schema + Store | Week 2 | Data primitives implemented, SQLite store, basic CRUD |
| M2: First Connector | Week 4 | Apple Health XML import working end-to-end |
| M3: MCP Server | Week 6 | Agent can query and write health data via MCP |
| M4: Desktop UI v1 | Week 8 | Import sources, browse data, graph view, manage permissions |
| M4b: iOS Companion | Week 10 | HealthKit sync, Bonjour discovery, delta sync to desktop app |
| M5: Public Alpha | Week 12 | Phase 1 complete, usable by early adopters |
| M6: Trial Protocols | Week 14 | Structured protocol schema, literature API clients, example agent prompts |
| M7: Model Runtime | Week 20 | Local HuggingFace model execution via Python subprocess |
| M8: Shared Trials Alpha | Week 28 | Users can publish/join shared trials, anonymized aggregation between 10+ nodes |
| M9: Federation Beta | Week 36 | 50+ shared trials, trial marketplace, population queries |
