import { z } from 'zod';

export const resultSchema = z.object({
  id: z.string().uuid(),
  source_id: z.string().uuid().nullable().optional(),
  name: z.string(),
  category: z.string().nullable().optional(),
  value: z.number().nullable().optional(),
  value_text: z.string().nullable().optional(),
  unit: z.string().nullable().optional(),
  reference_low: z.number().nullable().optional(),
  reference_high: z.number().nullable().optional(),
  timestamp: z.string(),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
});

export type Result = z.infer<typeof resultSchema>;

export const insertResultSchema = resultSchema.omit({ id: true, created_at: true });
export type InsertResult = z.infer<typeof insertResultSchema>;
