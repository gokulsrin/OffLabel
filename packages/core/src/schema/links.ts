import { z } from 'zod';

export const recordType = z.enum([
  'events',
  'interventions',
  'results',
  'conditions',
  'notes',
  'documents',
  'people',
]);

export const linkSchema = z.object({
  id: z.string().uuid(),
  from_type: recordType,
  from_id: z.string().uuid(),
  to_type: recordType,
  to_id: z.string().uuid(),
  relation: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
});

export type Link = z.infer<typeof linkSchema>;

export const insertLinkSchema = linkSchema.omit({ id: true, created_at: true });
export type InsertLink = z.infer<typeof insertLinkSchema>;
