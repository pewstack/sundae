import type { PermissionSet } from '@sundae/libs/registry';
import * as z from 'zod';

/** A grant as it crosses a form or an action boundary: resource to actions. */
export const PermissionSetValidation = z.record(
  z.string().min(1),
  z.array(z.enum(['read', 'write'])),
);

/**
 * Reads a stored grant, treating anything unreadable as granting nothing.
 *
 * A role row outlives the apps that declared its resources, so an entry the
 * product no longer understands must deny rather than throw.
 * @param permission - The JSON a role row holds.
 * @returns The permissions the row grants.
 */
export const parsePermissionSet = (permission: string | null): PermissionSet => {
  if (permission === null) {
    return {};
  }

  const parsed = PermissionSetValidation.safeParse(JSON.parse(permission));

  return parsed.success ? parsed.data : {};
};

/**
 * A custom role and what it may do. Better Auth stores a member's roles as
 * one comma-separated string, so a name must not contain a comma, and an
 * underscore is refused too so a role can never collide with the `add_role`
 * tab sentinel.
 */
export const RoleValidation = z.object({
  name: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9 -]+$/iu),
  permissions: PermissionSetValidation,
});
