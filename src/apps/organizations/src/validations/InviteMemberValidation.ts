import * as z from 'zod';

export const InviteMemberValidation = z.object({
  email: z.email(),
  role: z.enum(['member', 'admin']),
});
