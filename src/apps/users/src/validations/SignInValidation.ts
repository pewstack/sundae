import * as z from 'zod';

export const SignInValidation = z.object({
  email: z.email(),
  password: z.string().min(1),
});
