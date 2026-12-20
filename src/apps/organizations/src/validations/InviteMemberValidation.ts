import * as z from 'zod';

// The role is an open string rather than an enum: a tenant defines its own
// roles, so what may be handed out is data the caller checks against the
// organization's known roles.
export const InviteMemberValidation = z.object({
  email: z.email(),
  role: z
    .string()
    .min(1)
    .regex(/^[a-z0-9 -]+$/iu),
});
