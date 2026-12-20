import * as z from 'zod';

export const ChurchCreateValidation = z.object({
  name: z.string().min(1),
});
