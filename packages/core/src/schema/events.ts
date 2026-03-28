import { z } from 'zod';

export const eventSchema = z.object({
  id: z.string().uuid(),
  source_id: z.string().uuid().nullable().optional(),
  type: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  timestamp: z.string(),
  end_timestamp: z.string().nullable().optional(),
  created_at: z.string(),
  created_by: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
});

export type Event = z.infer<typeof eventSchema>;

export const insertEventSchema = eventSchema.omit({ id: true, created_at: true });
export type InsertEvent = z.infer<typeof insertEventSchema>;
