import { z } from 'zod';

export const documentSchema = z.object({
  id: z.string().uuid(),
  source_id: z.string().uuid().nullable().optional(),
  filename: z.string(),
  mime_type: z.string().nullable().optional(),
  size: z.number().int().nonnegative().nullable().optional(),
  path: z.string().nullable().optional(),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
});

export type Document = z.infer<typeof documentSchema>;

export const insertDocumentSchema = documentSchema.omit({ id: true, created_at: true });
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
