import { z } from 'zod';

export const sourceType = z.enum(['portal', 'api', 'device', 'file', 'ios-companion']);
export const syncStatus = z.enum(['never', 'synced', 'stale', 'error']);

export const sourceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: sourceType,
  url: z.string().nullable().optional(),
  portal_type: z.string().nullable().optional(),
  data_types: z.string().nullable().optional(),
  auth_method: z.string().nullable().optional(),
  last_synced: z.string().nullable().optional(),
  sync_status: syncStatus.default('never'),
  record_count: z.number().int().nonnegative().default(0),
  notes: z.string().nullable().optional(),
  config: z.record(z.unknown()).nullable().optional(),
  created_at: z.string(),
});

export type Source = z.infer<typeof sourceSchema>;

export const insertSourceSchema = sourceSchema.omit({ id: true, created_at: true });
export type InsertSource = z.infer<typeof insertSourceSchema>;
