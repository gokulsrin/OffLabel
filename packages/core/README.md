# @offlabel/core

The data layer for OffLabel. Provides a local SQLite store with typed schemas, validated CRUD operations, full-text search, audit logging, and an embeddings table for vector search. Pure Node.js — no UI, no Electron, no MCP dependencies.

Used by `@offlabel/mcp` (the MCP server) and `@offlabel/app` (the Electron desktop app).

## Quick Start

```typescript
import { openDatabase, migrate, insertEvent, findEvents } from '@offlabel/core';

const db = openDatabase('./my-health.db');  // or ':memory:' for tests
migrate(db);

const event = insertEvent(db, { timestamp: '2024-01-15', type: 'lab-visit' });
const recent = findEvents(db, { timestampGte: '2024-01-01' });
```

---

## Data Model

### Common Fields

Every primitive record shares these fields:

| Column | Type | Required | Description |
|--------|------|----------|-------------|
| `id` | TEXT (UUID) | Auto-generated | Primary key, generated on insert |
| `source_id` | TEXT (UUID) | No | FK to `sources` — where this data came from |
| `created_at` | TEXT (ISO 8601) | Auto-generated | When the record was created |
| `created_by` | TEXT | No | Who created it: `'user'`, `'agent:<name>'`, `'model:<id>'` |
| `data` | TEXT (JSON) | No | Extensibility column for arbitrary key-value data |

`id` and `created_at` are generated automatically on insert — never pass them in.

The `data` column is for fields that don't justify their own column. Pass a plain object; it's stringified to JSON on write and parsed on read.

---

### Events

Discrete health occurrences with a point in time.

**Examples:** Doctor visits, ER trips, surgeries, vaccines, symptom episodes, workout sessions, sleep sessions.

| Column | Type | Required | Description |
|--------|------|----------|-------------|
| `type` | TEXT | No | Category of event (e.g., `'visit'`, `'surgery'`, `'symptom'`) |
| `description` | TEXT | No | Freeform description |
| `timestamp` | TEXT | **Yes** | When it happened (ISO 8601) |
| `end_timestamp` | TEXT | No | When it ended (for events with duration) |

```typescript
insertEvent(db, {
  timestamp: '2024-03-15T09:00:00Z',
  type: 'visit',
  description: 'Annual physical with Dr. Smith',
});
```

---

### Interventions

Everything you deliberately do to affect your health — substances and behavioral protocols.

**Examples:** Metformin 500mg BID, creatine 5g daily, cold plunge 3min/45F, zone 2 cardio 3x/week, 16:8 fasting.

| Column | Type | Required | Valid Values | Description |
|--------|------|----------|-------------|-------------|
| `name` | TEXT | **Yes** | | Name of the intervention |
| `category` | TEXT | No | `substance`, `behavioral`, `exercise`, `dietary`, `device` | What kind of intervention |
| `dose` | TEXT | No | | Dosage (TEXT not REAL — can be "500mg", "2 puffs", "3 min") |
| `unit` | TEXT | No | | Unit of measurement |
| `frequency` | TEXT | No | | How often (e.g., `'daily'`, `'3x/week'`) |
| `route` | TEXT | No | | Route of administration (e.g., `'oral'`, `'topical'`) |
| `start_date` | TEXT | No | | When you started |
| `end_date` | TEXT | No | | When you stopped (null if ongoing) |
| `active` | BOOLEAN | No (default: true) | | Whether you're currently doing this |

```typescript
insertIntervention(db, {
  name: 'Creatine Monohydrate',
  category: 'substance',
  dose: '5g',
  frequency: 'daily',
  start_date: '2024-01-01',
});
```

---

### Results

Quantitative measurements from any source — labs, vitals, wearables, subjective scores.

**Examples:** A1C 5.8%, heart rate 72 bpm, HRV 45ms, sleep score 85, mood 7/10.

| Column | Type | Required | Description |
|--------|------|----------|-------------|
| `name` | TEXT | **Yes** | What was measured (e.g., `'Heart Rate'`, `'A1C'`, `'Sleep Score'`) |
| `category` | TEXT | No | Grouping (e.g., `'vitals'`, `'labs'`, `'wearable'`, `'subjective'`) |
| `value` | REAL | No | Numeric value |
| `value_text` | TEXT | No | Text value (for non-numeric results like `'positive'`) |
| `unit` | TEXT | No | Unit of measurement (e.g., `'bpm'`, `'%'`, `'mg/dL'`) |
| `reference_low` | REAL | No | Low end of reference range |
| `reference_high` | REAL | No | High end of reference range |
| `timestamp` | TEXT | **Yes** | When measured (ISO 8601) |

```typescript
insertResult(db, {
  name: 'Hemoglobin A1C',
  category: 'labs',
  value: 5.8,
  unit: '%',
  reference_low: 4.0,
  reference_high: 5.6,
  timestamp: '2024-03-15',
});
```

**Indexed on:** `(name, timestamp)` for efficient time-series queries.

---

### Conditions

Ongoing diagnoses, chronic states, and allergies. Persistent records that link to many other types.

**Examples:** Type 2 diabetes, hypertension, ADHD, seasonal allergies, MTHFR variant.

| Column | Type | Required | Valid Values | Description |
|--------|------|----------|-------------|-------------|
| `name` | TEXT | **Yes** | | Name of the condition |
| `status` | TEXT | No (default: `'active'`) | `active`, `resolved`, `managed` | Current status |
| `severity` | TEXT | No | | Severity description |
| `diagnosed_date` | TEXT | No | | When diagnosed |
| `resolved_date` | TEXT | No | | When resolved (if applicable) |

```typescript
insertCondition(db, {
  name: 'Type 2 Diabetes',
  status: 'managed',
  diagnosed_date: '2020-06-15',
});
```

---

### Notes

Freeform text — journal entries, appointment summaries, agent annotations, symptom logs.

| Column | Type | Required | Description |
|--------|------|----------|-------------|
| `title` | TEXT | No | Optional title |
| `body` | TEXT | No | The note content |
| `updated_at` | TEXT | No | Last modified timestamp |

```typescript
insertNote(db, {
  title: 'Morning check-in',
  body: 'Slept 7.5 hours, energy level 8/10. Took creatine and vitamin D.',
});
```

**Full-text search:** Notes are indexed with FTS5. Use `findNotes(db, { search: 'creatine' })` for keyword search.

---

### Documents

File references and metadata for PDFs, images, EKG traces, clinical notes.

| Column | Type | Required | Description |
|--------|------|----------|-------------|
| `filename` | TEXT | **Yes** | Original filename |
| `mime_type` | TEXT | No | MIME type (e.g., `'application/pdf'`, `'image/jpeg'`) |
| `size` | INTEGER | No | File size in bytes |
| `path` | TEXT | No | Path to the file on disk |

```typescript
insertDocument(db, {
  filename: 'bloodwork-2024-03.pdf',
  mime_type: 'application/pdf',
  size: 102400,
  path: '/data/documents/bloodwork-2024-03.pdf',
});
```

**Full-text search:** Documents are indexed by filename with FTS5.

---

### People

Providers, family members, and specialists. Hub nodes that link to events, interventions, results, and documents.

| Column | Type | Required | Valid Values | Description |
|--------|------|----------|-------------|-------------|
| `name` | TEXT | **Yes** | | Person's name |
| `role` | TEXT | No | `provider`, `family`, `self`, `other` | Relationship to the user |
| `specialty` | TEXT | No | | Medical specialty (for providers) |
| `relationship` | TEXT | No | | Family relationship (e.g., `'mother'`, `'brother'`) |
| `contact_info` | TEXT | No | | Phone, email, address |

```typescript
insertPerson(db, {
  name: 'Dr. Sarah Chen',
  role: 'provider',
  specialty: 'Endocrinology',
});
```

---

## CRUD API

Every primitive has the same five functions:

```typescript
// Insert — validates with Zod, generates UUID + created_at, logs to audit
const record = insertEvent(db, { ...data }, { createdBy: 'agent:claude' });

// Find by ID — returns typed result or null
const found = findEventById(db, record.id);

// Find many — with table-specific filters + limit/offset/orderBy
const list = findEvents(db, { type: 'visit', timestampGte: '2024-01-01' }, { limit: 10 });

// Update — partial update, logs previous state to audit
const updated = updateEvent(db, record.id, { description: 'Updated description' });

// Remove — deletes row, logs full previous state to audit
const removed = removeEvent(db, record.id);  // returns boolean
```

### Table-Specific Filters

| Table | Available Filters |
|-------|-------------------|
| `findEvents` | `type`, `timestampGte`, `timestampLte` |
| `findInterventions` | `name`, `category`, `active` |
| `findResults` | `name`, `category`, `timestampGte`, `timestampLte` |
| `findConditions` | `name`, `status` |
| `findNotes` | `search` (FTS keyword search) |
| `findDocuments` | `mime_type`, `search` (FTS keyword search) |
| `findPeople` | `name`, `role` |
| `findSources` | `type`, `sync_status` |

---

## Tags

Freeform labels attachable to any record across any table.

```typescript
import { createTag, tagRecord, findTagsForRecord, findRecordsByTag } from '@offlabel/core';

// Create a tag
const tag = createTag(db, 'cardio', '#ff0000');

// Tag a record
tagRecord(db, tag.id, 'events', event.id);

// Find all tags on a record
const tags = findTagsForRecord(db, 'events', event.id);

// Find all records with a tag
const records = findRecordsByTag(db, tag.id);           // all types
const events = findRecordsByTag(db, tag.id, 'events');  // just events
```

---

## Links

Typed edges connecting any record to any other record. This is what powers the graph view and backlinks.

```typescript
import { createLink, findLinksFrom, findLinksTo, removeLink } from '@offlabel/core';

// Link an event to a person
const link = createLink(db, {
  fromType: 'events',
  fromId: event.id,
  toType: 'people',
  toId: doctor.id,
  relation: 'provider',
});

// Query links
const outgoing = findLinksFrom(db, 'events', event.id);
const incoming = findLinksTo(db, 'people', doctor.id);
const prescriptions = findLinksFrom(db, 'people', doctor.id, 'prescribed');
```

---

## Profile (User Demographics)

A singleton table storing baseline demographic data that contextualizes health record interpretation (age-adjusted reference ranges, sex-specific risk calculators, drug dosing).

| Column | Type | Description |
|--------|------|-------------|
| `date_of_birth` | TEXT | ISO 8601 date |
| `sex` | TEXT | `male`, `female`, `other` |
| `height_cm` | REAL | Height in centimeters |
| `blood_type` | TEXT | e.g., `O+`, `A-`, `AB+` |
| `ethnicity` | TEXT | Ethnicity |
| `data` | TEXT (JSON) | Everything else (occupation, emergency contact, preferences) |

```typescript
import { getProfile, upsertProfile, updateProfile } from '@offlabel/core';

// Get profile (returns null if not set)
const profile = getProfile(db);

// Create or fully replace profile
upsertProfile(db, { date_of_birth: '1990-05-15', sex: 'male', height_cm: 178, blood_type: 'O+' });

// Partial update (preserves existing fields)
updateProfile(db, { blood_type: 'O+' });
```

One row per database. Uses upsert semantics — first call creates, subsequent calls update. Not a health primitive — it's infrastructure.

---

## Search

Three complementary search methods:

### 1. SQL (structured queries)

Use `findResults`, `findEvents`, etc. with typed filters, or use raw SQL via the MCP `db.query` tool.

```typescript
// All HR results above 100 in the last week
const highHR = findResults(db, {
  name: 'Heart Rate',
  timestampGte: '2024-03-18',
});
```

### 2. FTS5 (keyword text search)

Like grep over notes and documents. Powered by SQLite FTS5 with auto-synced triggers.

```typescript
// Find notes mentioning creatine
const notes = findNotes(db, { search: 'creatine' });

// Find documents by filename
const docs = findDocuments(db, { search: 'bloodwork' });
```

### 3. Vector Similarity (semantic search — Phase 3)

The `embeddings` table stores vector embeddings for any record. When `sqlite-vec` is added, this enables k-NN semantic search across all record types — "find everything related to cardiovascular health" even if records don't share keywords.

```sql
-- Future: semantic search via sqlite-vec
SELECT record_type, record_id, distance
FROM vec_embeddings
WHERE embedding MATCH ?  -- query vector
ORDER BY distance LIMIT 10
```

---

## Audit Log

Every write (insert, update, delete) is automatically logged with the previous state.

```typescript
import { queryAuditLog, revertWrite } from '@offlabel/core';

// Query the audit trail
const entries = queryAuditLog(db, {
  tableName: 'events',          // filter by table
  recordId: event.id,           // filter by record
  agentId: 'agent:claude',      // filter by who did it
  since: '2024-03-01',          // filter by time
  limit: 50,
});

// Undo any write — restores previous state
revertWrite(db, entries[0].id);
```

Each audit entry contains:
- `action`: `INSERT`, `UPDATE`, `DELETE`, or `REVERT`
- `table_name` and `record_id`: what was changed
- `agent_id`: who made the change
- `previous_state`: full JSON snapshot before the change (for update/delete)
- `timestamp`: when it happened

---

## Sources (Data Source Registry)

Tracks where the user's health data lives — not just import history, but all potential sources.

| Column | Type | Required | Valid Values | Description |
|--------|------|----------|-------------|-------------|
| `name` | TEXT | **Yes** | | Source name (e.g., "Stanford MyChart", "Oura Ring") |
| `type` | TEXT | **Yes** | `portal`, `api`, `device`, `file`, `ios-companion` | Kind of source |
| `url` | TEXT | No | | Login URL for portals |
| `portal_type` | TEXT | No | | Known portal template (`mychart`, `quest`, `labcorp`) |
| `data_types` | TEXT | No | | What data is available |
| `auth_method` | TEXT | No | | `browser-login`, `oauth`, `api-key`, `manual-export` |
| `last_synced` | TEXT | No | | When last extracted |
| `sync_status` | TEXT | No (default: `'never'`) | `never`, `synced`, `stale`, `error` | Current status |
| `record_count` | INTEGER | No (default: 0) | | Records imported from this source |
| `notes` | TEXT | No | | User context |
| `config` | TEXT (JSON) | No | | Source-specific configuration |

```typescript
import { insertSource, findSources, findStaleSources } from '@offlabel/core';

const source = insertSource(db, {
  name: 'Oura Ring',
  type: 'api',
  sync_status: 'synced',
});

const stale = findStaleSources(db);  // sources overdue for sync
```

---

## Testing

All tests use in-memory SQLite — fast and isolated.

```typescript
import { openDatabase, migrate } from '@offlabel/core';

let db;
beforeEach(() => {
  db = openDatabase(':memory:');
  migrate(db);
});
```

Run tests:

```bash
npm test                                   # all tests
npm test -- --workspace=@offlabel/core     # just this package
```
