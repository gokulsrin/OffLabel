import { describe, it, expect, beforeEach } from 'vitest';
import { openDatabase, migrate } from '@offlabel/core';
import type { Database } from '@offlabel/core';
import {
  insertSource,
  findSources,
  findStaleSources,
  updateSource,
} from '@offlabel/core';

let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
  migrate(db);
});

describe('sources_add behavior', () => {
  it('creates a data source', () => {
    const source = insertSource(db, {
      name: 'Oura Ring',
      type: 'api',
    });
    expect(source.id).toBeTruthy();
    expect(source.name).toBe('Oura Ring');
    expect(source.type).toBe('api');
    expect(source.sync_status).toBe('never');
  });
});

describe('sources_list behavior', () => {
  it('returns all sources', () => {
    insertSource(db, { name: 'Oura', type: 'api' });
    insertSource(db, { name: 'MyChart', type: 'portal', portal_type: 'mychart' });

    const sources = findSources(db);
    expect(sources).toHaveLength(2);
  });
});

describe('sources_update_sync behavior', () => {
  it('updates sync status and last_synced', () => {
    const source = insertSource(db, { name: 'Oura', type: 'api' });

    const updated = updateSource(db, source.id, {
      sync_status: 'synced',
      record_count: 150,
      last_synced: new Date().toISOString(),
    });

    expect(updated.sync_status).toBe('synced');
    expect(updated.record_count).toBe(150);
    expect(updated.last_synced).toBeTruthy();
  });
});

describe('sources_stale behavior', () => {
  it('returns only stale sources', () => {
    insertSource(db, { name: 'Oura', type: 'api' });
    const staleSource = insertSource(db, { name: 'MyChart', type: 'portal' });
    updateSource(db, staleSource.id, { sync_status: 'stale' });

    const stale = findStaleSources(db);
    expect(stale).toHaveLength(1);
    expect(stale[0].name).toBe('MyChart');
  });
});
