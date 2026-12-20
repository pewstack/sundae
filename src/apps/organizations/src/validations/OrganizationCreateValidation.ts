import * as z from 'zod';

export const OrganizationSlugValidation = z
  .string()
  .min(1)
  .regex(/^[a-z0-9-]+$/u);

export const OrganizationCreateValidation = z.object({
  name: z.string().min(1),
});
