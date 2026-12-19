import * as z from 'zod';

export const ChurchCreateValidation = z.object({
  name: z.string().min(1),
  slug: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/u),
});
