import { z } from 'zod';

export const personRole = z.enum(['provider', 'family', 'self', 'other']);

export const personSchema = z.object({
  id: z.string().uuid(),
  source_id: z.string().uuid().nullable().optional(),
  name: z.string(),
  role: personRole.nullable().optional(),
  specialty: z.string().nullable().optional(),
  relationship: z.string().nullable().optional(),
  contact_info: z.string().nullable().optional(),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
});

export type Person = z.infer<typeof personSchema>;

export const insertPersonSchema = personSchema.omit({ id: true, created_at: true });
export type InsertPerson = z.infer<typeof insertPersonSchema>;
