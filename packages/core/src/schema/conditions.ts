import { z } from 'zod';

export const conditionStatus = z.enum(['active', 'resolved', 'managed']);

export const conditionSchema = z.object({
  id: z.string().uuid(),
  source_id: z.string().uuid().nullable().optional(),
  name: z.string(),
  status: conditionStatus.default('active'),
  severity: z.string().nullable().optional(),
  diagnosed_date: z.string().nullable().optional(),
  resolved_date: z.string().nullable().optional(),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
});

export type Condition = z.infer<typeof conditionSchema>;

export const insertConditionSchema = conditionSchema.omit({ id: true, created_at: true });
export type InsertCondition = z.infer<typeof insertConditionSchema>;
