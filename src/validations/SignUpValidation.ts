import * as z from 'zod';

export const SignUpValidation = z.object({
  name: z.string().min(1),
  email: z.email(),
  password: z.string().min(8),
});
