import { z } from 'zod';

export const tagSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  color: z.string().nullable().optional(),
});

export type Tag = z.infer<typeof tagSchema>;

export const insertTagSchema = tagSchema.omit({ id: true });
export type InsertTag = z.infer<typeof insertTagSchema>;
