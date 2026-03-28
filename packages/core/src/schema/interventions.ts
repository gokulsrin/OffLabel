import { z } from 'zod';

export const interventionCategory = z.enum([
  'substance',
  'behavioral',
  'exercise',
  'dietary',
  'device',
]);

export const interventionSchema = z.object({
  id: z.string().uuid(),
  source_id: z.string().uuid().nullable().optional(),
  name: z.string(),
  category: interventionCategory.nullable().optional(),
  dose: z.string().nullable().optional(),
  unit: z.string().nullable().optional(),
  frequency: z.string().nullable().optional(),
  route: z.string().nullable().optional(),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  active: z.boolean().default(true),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
});

export type Intervention = z.infer<typeof interventionSchema>;

export const insertInterventionSchema = interventionSchema.omit({ id: true, created_at: true });
export type InsertIntervention = z.infer<typeof insertInterventionSchema>;
