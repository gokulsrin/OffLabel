import { z } from 'zod';

export const profileSex = z.enum(['male', 'female', 'other']);

export const profileSchema = z.object({
  id: z.string().default('default'),
  date_of_birth: z.string().nullable().optional(),
  sex: profileSex.nullable().optional(),
  height_cm: z.number().nullable().optional(),
  blood_type: z.string().nullable().optional(),
  ethnicity: z.string().nullable().optional(),
  data: z.record(z.unknown()).nullable().optional(),
  updated_at: z.string(),
});

export type Profile = z.infer<typeof profileSchema>;

export const upsertProfileSchema = profileSchema.omit({ id: true, updated_at: true });
export type UpsertProfile = z.infer<typeof upsertProfileSchema>;
