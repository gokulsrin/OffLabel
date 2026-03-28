import { describe, it, expect } from 'vitest';
import {
  insertEventSchema,
  insertInterventionSchema,
  insertResultSchema,
  insertConditionSchema,
  insertNoteSchema,
  insertDocumentSchema,
  insertPersonSchema,
  insertSourceSchema,
  insertTagSchema,
  insertLinkSchema,
} from '../src/schema/index.js';

describe('event schema', () => {
  it('accepts valid event', () => {
    const result = insertEventSchema.safeParse({ timestamp: '2024-01-15T10:30:00Z' });
    expect(result.success).toBe(true);
  });

  it('rejects missing timestamp', () => {
    const result = insertEventSchema.safeParse({ type: 'visit' });
    expect(result.success).toBe(false);
  });

  it('accepts data as arbitrary object', () => {
    const result = insertEventSchema.safeParse({
      timestamp: '2024-01-15',
      data: { custom_field: 42, nested: { a: 1 } },
    });
    expect(result.success).toBe(true);
  });
});

describe('intervention schema', () => {
  it('accepts valid intervention', () => {
    const result = insertInterventionSchema.safeParse({ name: 'Creatine', dose: '5g' });
    expect(result.success).toBe(true);
  });

  it('rejects missing name', () => {
    const result = insertInterventionSchema.safeParse({ dose: '5g' });
    expect(result.success).toBe(false);
  });

  it('rejects invalid category', () => {
    const result = insertInterventionSchema.safeParse({
      name: 'Test',
      category: 'invalid',
    });
    expect(result.success).toBe(false);
  });

  it('accepts valid categories', () => {
    for (const cat of ['substance', 'behavioral', 'exercise', 'dietary', 'device']) {
      const result = insertInterventionSchema.safeParse({ name: 'Test', category: cat });
      expect(result.success).toBe(true);
    }
  });

  it('defaults active to true', () => {
    const result = insertInterventionSchema.parse({ name: 'Test' });
    expect(result.active).toBe(true);
  });
});

describe('result schema', () => {
  it('accepts valid result', () => {
    const result = insertResultSchema.safeParse({
      name: 'Heart Rate',
      value: 72,
      unit: 'bpm',
      timestamp: '2024-01-15T10:30:00Z',
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing name', () => {
    const result = insertResultSchema.safeParse({ timestamp: '2024-01-15', value: 72 });
    expect(result.success).toBe(false);
  });

  it('rejects missing timestamp', () => {
    const result = insertResultSchema.safeParse({ name: 'HR', value: 72 });
    expect(result.success).toBe(false);
  });
});

describe('condition schema', () => {
  it('accepts valid condition', () => {
    const result = insertConditionSchema.safeParse({ name: 'Type 2 Diabetes' });
    expect(result.success).toBe(true);
  });

  it('defaults status to active', () => {
    const result = insertConditionSchema.parse({ name: 'Hypertension' });
    expect(result.status).toBe('active');
  });

  it('rejects invalid status', () => {
    const result = insertConditionSchema.safeParse({ name: 'Test', status: 'invalid' });
    expect(result.success).toBe(false);
  });
});

describe('note schema', () => {
  it('accepts valid note', () => {
    const result = insertNoteSchema.safeParse({ title: 'My note', body: 'Content here' });
    expect(result.success).toBe(true);
  });

  it('accepts note with just body', () => {
    const result = insertNoteSchema.safeParse({ body: 'Content' });
    expect(result.success).toBe(true);
  });
});

describe('document schema', () => {
  it('accepts valid document', () => {
    const result = insertDocumentSchema.safeParse({
      filename: 'bloodwork.pdf',
      mime_type: 'application/pdf',
      size: 102400,
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing filename', () => {
    const result = insertDocumentSchema.safeParse({ mime_type: 'application/pdf' });
    expect(result.success).toBe(false);
  });
});

describe('person schema', () => {
  it('accepts valid person', () => {
    const result = insertPersonSchema.safeParse({
      name: 'Dr. Smith',
      role: 'provider',
      specialty: 'Cardiology',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid role', () => {
    const result = insertPersonSchema.safeParse({ name: 'Test', role: 'invalid' });
    expect(result.success).toBe(false);
  });
});

describe('source schema', () => {
  it('accepts valid source', () => {
    const result = insertSourceSchema.safeParse({
      name: 'Oura Ring',
      type: 'api',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid type', () => {
    const result = insertSourceSchema.safeParse({ name: 'Test', type: 'invalid' });
    expect(result.success).toBe(false);
  });
});

describe('tag schema', () => {
  it('accepts valid tag', () => {
    const result = insertTagSchema.safeParse({ name: 'cardio' });
    expect(result.success).toBe(true);
  });
});

describe('link schema', () => {
  it('accepts valid link', () => {
    const result = insertLinkSchema.safeParse({
      from_type: 'events',
      from_id: '00000000-0000-0000-0000-000000000001',
      to_type: 'people',
      to_id: '00000000-0000-0000-0000-000000000002',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid record type', () => {
    const result = insertLinkSchema.safeParse({
      from_type: 'invalid_table',
      from_id: '00000000-0000-0000-0000-000000000001',
      to_type: 'people',
      to_id: '00000000-0000-0000-0000-000000000002',
    });
    expect(result.success).toBe(false);
  });
});

describe('insert schemas omit id and created_at', () => {
  it('event insert schema has no id or created_at', () => {
    const shape = insertEventSchema.shape;
    expect('id' in shape).toBe(false);
    expect('created_at' in shape).toBe(false);
    expect('timestamp' in shape).toBe(true);
  });

  it('intervention insert schema has no id or created_at', () => {
    const shape = insertInterventionSchema.shape;
    expect('id' in shape).toBe(false);
    expect('created_at' in shape).toBe(false);
    expect('name' in shape).toBe(true);
  });
});
