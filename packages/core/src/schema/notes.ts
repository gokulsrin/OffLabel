import { z } from 'zod';

export const noteSchema = z.object({
  id: z.string().uuid(),
  source_id: z.string().uuid().nullable().optional(),
  title: z.string().nullable().optional(),
  body: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
});

export type Note = z.infer<typeof noteSchema>;

export const insertNoteSchema = noteSchema.omit({ id: true, created_at: true });
export type InsertNote = z.infer<typeof insertNoteSchema>;
