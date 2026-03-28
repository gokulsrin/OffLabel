import { describe, it, expect, beforeEach } from 'vitest';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import type { Database } from '../src/db/connection.js';
import {
  insertEvent,
  findEventById,
  findEvents,
  updateEvent,
  removeEvent,
} from '../src/repo/events.js';
import {
  insertResult,
  findResultById,
  findResults,
} from '../src/repo/results.js';
import {
  insertIntervention,
  findInterventionById,
  findInterventions,
} from '../src/repo/interventions.js';
import {
  insertCondition,
  findConditionById,
} from '../src/repo/conditions.js';
import {
  insertNote,
  findNotes,
} from '../src/repo/notes.js';
import {
  insertPerson,
  findPeople,
} from '../src/repo/people.js';
import { createTag, tagRecord, findTagsForRecord } from '../src/repo/tags.js';
import { createLink, findLinksFrom, findLinksTo } from '../src/repo/links.js';
import { queryAuditLog, revertWrite } from '../src/repo/audit.js';
import { getProfile, upsertProfile, updateProfile } from '../src/repo/profile.js';

let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
  migrate(db);
});

describe('events CRUD', () => {
  it('inserts and finds an event', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15T10:30:00Z', type: 'visit' });
    expect(event.id).toBeTruthy();
    expect(event.created_at).toBeTruthy();
    expect(event.type).toBe('visit');

    const found = findEventById(db, event.id);
    expect(found).toEqual(event);
  });

  it('returns null for nonexistent id', () => {
    const found = findEventById(db, '00000000-0000-0000-0000-000000000000');
    expect(found).toBeNull();
  });

  it('filters events by type', () => {
    insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    insertEvent(db, { timestamp: '2024-01-16', type: 'lab' });
    insertEvent(db, { timestamp: '2024-01-17', type: 'visit' });

    const visits = findEvents(db, { type: 'visit' });
    expect(visits).toHaveLength(2);
    expect(visits.every((e) => e.type === 'visit')).toBe(true);
  });

  it('filters events by timestamp range', () => {
    insertEvent(db, { timestamp: '2024-01-10' });
    insertEvent(db, { timestamp: '2024-01-20' });
    insertEvent(db, { timestamp: '2024-01-30' });

    const range = findEvents(db, { timestampGte: '2024-01-15', timestampLte: '2024-01-25' });
    expect(range).toHaveLength(1);
    expect(range[0].timestamp).toBe('2024-01-20');
  });

  it('updates an event', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    const updated = updateEvent(db, event.id, { description: 'Annual checkup' });
    expect(updated.description).toBe('Annual checkup');
    expect(updated.type).toBe('visit'); // preserved
  });

  it('removes an event', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15' });
    const removed = removeEvent(db, event.id);
    expect(removed).toBe(true);
    expect(findEventById(db, event.id)).toBeNull();
  });

  it('returns false when removing nonexistent', () => {
    expect(removeEvent(db, '00000000-0000-0000-0000-000000000000')).toBe(false);
  });
});

describe('results CRUD', () => {
  it('inserts and finds a result', () => {
    const result = insertResult(db, {
      name: 'Heart Rate',
      value: 72,
      unit: 'bpm',
      timestamp: '2024-01-15T10:30:00Z',
    });
    expect(result.id).toBeTruthy();
    expect(result.value).toBe(72);

    const found = findResultById(db, result.id);
    expect(found?.name).toBe('Heart Rate');
  });

  it('filters results by name and timestamp', () => {
    insertResult(db, { name: 'HR', value: 70, timestamp: '2024-01-10' });
    insertResult(db, { name: 'HR', value: 75, timestamp: '2024-01-20' });
    insertResult(db, { name: 'SpO2', value: 98, timestamp: '2024-01-15' });

    const hr = findResults(db, { name: 'HR' });
    expect(hr).toHaveLength(2);

    const recent = findResults(db, { name: 'HR', timestampGte: '2024-01-15' });
    expect(recent).toHaveLength(1);
    expect(recent[0].value).toBe(75);
  });
});

describe('interventions CRUD', () => {
  it('inserts with boolean active', () => {
    const intervention = insertIntervention(db, {
      name: 'Creatine',
      category: 'substance',
      dose: '5g',
      frequency: 'daily',
    });
    expect(intervention.active).toBe(true);
    expect(typeof intervention.active).toBe('boolean');
  });

  it('filters by active status', () => {
    insertIntervention(db, { name: 'Creatine', active: true });
    insertIntervention(db, { name: 'Old Med', active: false });

    const active = findInterventions(db, { active: true });
    expect(active).toHaveLength(1);
    expect(active[0].name).toBe('Creatine');
  });
});

describe('conditions', () => {
  it('inserts with default status', () => {
    const condition = insertCondition(db, { name: 'Hypertension' });
    expect(condition.status).toBe('active');
  });

  it('finds by id', () => {
    const condition = insertCondition(db, { name: 'ADHD', status: 'managed' });
    const found = findConditionById(db, condition.id);
    expect(found?.status).toBe('managed');
  });
});

describe('notes with FTS', () => {
  it('searches notes by content', () => {
    insertNote(db, { title: 'Morning routine', body: 'Took creatine and did cold plunge' });
    insertNote(db, { title: 'Lab results', body: 'A1C came back at 5.8' });

    const results = findNotes(db, { search: 'creatine' });
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Morning routine');
  });
});

describe('people', () => {
  it('inserts and filters by role', () => {
    insertPerson(db, { name: 'Dr. Smith', role: 'provider', specialty: 'Cardiology' });
    insertPerson(db, { name: 'Mom', role: 'family', relationship: 'mother' });

    const providers = findPeople(db, { role: 'provider' });
    expect(providers).toHaveLength(1);
    expect(providers[0].specialty).toBe('Cardiology');
  });
});

describe('data JSON column', () => {
  it('round-trips JSON data', () => {
    const event = insertEvent(db, {
      timestamp: '2024-01-15',
      data: { custom: 'value', nested: { a: [1, 2, 3] } },
    });
    const found = findEventById(db, event.id);
    expect(found?.data).toEqual({ custom: 'value', nested: { a: [1, 2, 3] } });
  });

  it('handles null data', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15' });
    const found = findEventById(db, event.id);
    expect(found?.data).toBeNull();
  });
});

describe('tags', () => {
  it('creates and finds tags for records', () => {
    const tag = createTag(db, 'cardio', '#ff0000');
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'workout' });

    tagRecord(db, tag.id, 'events', event.id);

    const tags = findTagsForRecord(db, 'events', event.id);
    expect(tags).toHaveLength(1);
    expect(tags[0].name).toBe('cardio');
  });
});

describe('links', () => {
  it('creates and queries links', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    const person = insertPerson(db, { name: 'Dr. Smith', role: 'provider' });

    const link = createLink(db, {
      fromType: 'events',
      fromId: event.id,
      toType: 'people',
      toId: person.id,
      relation: 'provider',
    });

    expect(link.id).toBeTruthy();

    const fromLinks = findLinksFrom(db, 'events', event.id);
    expect(fromLinks).toHaveLength(1);
    expect(fromLinks[0].to_id).toBe(person.id);

    const toLinks = findLinksTo(db, 'people', person.id);
    expect(toLinks).toHaveLength(1);
    expect(toLinks[0].from_id).toBe(event.id);
  });
});

describe('audit log', () => {
  it('logs inserts', () => {
    insertEvent(db, { timestamp: '2024-01-15' });

    const entries = queryAuditLog(db, { tableName: 'events' });
    expect(entries).toHaveLength(1);
    expect(entries[0].action).toBe('INSERT');
  });

  it('logs updates with previous state', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    updateEvent(db, event.id, { type: 'lab' });

    const entries = queryAuditLog(db, { tableName: 'events', recordId: event.id });
    const updateEntry = entries.find((e) => e.action === 'UPDATE');
    expect(updateEntry).toBeDefined();
    expect(updateEntry!.previous_state).toBeDefined();
    expect((updateEntry!.previous_state as Record<string, unknown>).type).toBe('visit');
  });

  it('logs deletes with previous state', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    removeEvent(db, event.id);

    const entries = queryAuditLog(db, { tableName: 'events', recordId: event.id });
    const deleteEntry = entries.find((e) => e.action === 'DELETE');
    expect(deleteEntry).toBeDefined();
    expect(deleteEntry!.previous_state).toBeDefined();
  });

  it('reverts a delete', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    removeEvent(db, event.id);
    expect(findEventById(db, event.id)).toBeNull();

    const entries = queryAuditLog(db, { tableName: 'events', recordId: event.id });
    const deleteEntry = entries.find((e) => e.action === 'DELETE');
    revertWrite(db, deleteEntry!.id);

    const restored = findEventById(db, event.id);
    expect(restored).toBeDefined();
    expect(restored!.type).toBe('visit');
  });

  it('reverts an update', () => {
    const event = insertEvent(db, { timestamp: '2024-01-15', type: 'visit' });
    updateEvent(db, event.id, { type: 'lab' });

    const entries = queryAuditLog(db, { tableName: 'events', recordId: event.id });
    const updateEntry = entries.find((e) => e.action === 'UPDATE');
    revertWrite(db, updateEntry!.id);

    const restored = findEventById(db, event.id);
    expect(restored!.type).toBe('visit');
  });
});

describe('profile (singleton)', () => {
  it('returns null when no profile exists', () => {
    expect(getProfile(db)).toBeNull();
  });

  it('creates profile on first upsert', () => {
    const profile = upsertProfile(db, {
      date_of_birth: '1990-05-15',
      sex: 'male',
      height_cm: 178,
      blood_type: 'O+',
    });
    expect(profile.date_of_birth).toBe('1990-05-15');
    expect(profile.sex).toBe('male');
    expect(profile.height_cm).toBe(178);
    expect(profile.blood_type).toBe('O+');
    expect(profile.updated_at).toBeTruthy();
  });

  it('updates profile on second upsert (singleton)', () => {
    upsertProfile(db, { date_of_birth: '1990-05-15', sex: 'male' });
    const updated = upsertProfile(db, { date_of_birth: '1990-05-15', sex: 'male', height_cm: 180 });

    expect(updated.height_cm).toBe(180);

    // Verify still only one row
    const rows = db.prepare('SELECT COUNT(*) as count FROM profile').get() as { count: number };
    expect(rows.count).toBe(1);
  });

  it('merges partial updates', () => {
    upsertProfile(db, { date_of_birth: '1990-05-15', sex: 'male', height_cm: 178 });
    const updated = updateProfile(db, { blood_type: 'O+' });

    expect(updated.blood_type).toBe('O+');
    expect(updated.height_cm).toBe(178); // preserved
    expect(updated.sex).toBe('male'); // preserved
  });

  it('round-trips JSON data', () => {
    const profile = upsertProfile(db, {
      data: { occupation: 'Software Engineer', emergency_contact: { name: 'Jane', phone: '555-1234' } },
    });
    expect(profile.data).toEqual({
      occupation: 'Software Engineer',
      emergency_contact: { name: 'Jane', phone: '555-1234' },
    });
  });
});
