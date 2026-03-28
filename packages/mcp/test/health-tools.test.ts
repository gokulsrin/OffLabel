import { describe, it, expect, beforeEach } from 'vitest';
import { openDatabase, migrate } from '@offlabel/core';
import type { Database } from '@offlabel/core';
import {
  insertEvent,
  insertNote,
  findNotes,
  findDocuments,
  findTagsForRecord,
  findLinksFrom,
  createTag,
  findTagByName,
  tagRecord,
  createLink,
  insertPerson,
} from '@offlabel/core';

let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
  migrate(db);
});

describe('health_insert behavior', () => {
  it('inserts into events table', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' }, { createdBy: 'mcp' });
    expect(event.id).toBeTruthy();
    expect(event.created_by).toBe('mcp');
  });

  it('validates data with Zod (rejects invalid)', () => {
    expect(() => {
      // events requires timestamp
      insertEvent(db, { type: 'visit' } as any, { createdBy: 'mcp' });
    }).toThrow();
  });
});

describe('health_tag behavior', () => {
  it('creates tag and tags record', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15' });

    let tag = findTagByName(db, 'cardio');
    if (!tag) tag = createTag(db, 'cardio', '#ff0000');
    tagRecord(db, tag.id, 'events', event.id);

    const tags = findTagsForRecord(db, 'events', event.id);
    expect(tags).toHaveLength(1);
    expect(tags[0].name).toBe('cardio');
  });
});

describe('health_link behavior', () => {
  it('creates link between records', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    const person = insertPerson(db, { name: 'Dr. Smith', role: 'provider' });

    const link = createLink(db, {
      fromType: 'events',
      fromId: event.id,
      toType: 'people',
      toId: person.id,
      relation: 'provider',
    }, { createdBy: 'mcp' });

    expect(link.relation).toBe('provider');
    const links = findLinksFrom(db, 'events', event.id);
    expect(links).toHaveLength(1);
  });
});

describe('health_annotate behavior', () => {
  it('creates note and links to target record', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });

    const note = insertNote(db, { body: 'This was a routine checkup', title: 'Annotation' }, { createdBy: 'mcp' });
    const link = createLink(db, {
      fromType: 'events',
      fromId: event.id,
      toType: 'notes',
      toId: note.id,
      relation: 'annotation',
    }, { createdBy: 'mcp' });

    expect(note.body).toBe('This was a routine checkup');
    expect(link.relation).toBe('annotation');

    const links = findLinksFrom(db, 'events', event.id);
    expect(links).toHaveLength(1);
    expect(links[0].to_type).toBe('notes');
  });
});

describe('health_timeline behavior', () => {
  it('returns merged records from date range', () => {
    insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    insertEvent(db, { timestamp: '2024-02-15', type: 'lab' });
    insertEvent(db, { timestamp: '2024-06-15', type: 'outside-range' });

    const rows = db
      .prepare(
        `SELECT 'events' as _table, id, type as name, description, timestamp, data FROM events
         WHERE timestamp >= ? AND timestamp <= ?
         ORDER BY timestamp ASC`,
      )
      .all('2024-01-01', '2024-03-31');

    expect(rows).toHaveLength(2);
  });
});

describe('health_search behavior', () => {
  it('searches notes via FTS', () => {
    insertNote(db, { title: 'Morning', body: 'Took creatine and vitamin D' });
    insertNote(db, { title: 'Evening', body: 'Went for a run' });

    const results = findNotes(db, { search: 'creatine' });
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Morning');
  });

  it('searches documents via FTS', async () => {
    const { insertDocument } = await import('@offlabel/core');
    insertDocument(db, { filename: 'bloodwork-march-2024.pdf' });
    insertDocument(db, { filename: 'ekg-report.pdf' });

    const results = findDocuments(db, { search: 'bloodwork' });
    expect(results).toHaveLength(1);
    expect(results[0].filename).toBe('bloodwork-march-2024.pdf');
  });
});
