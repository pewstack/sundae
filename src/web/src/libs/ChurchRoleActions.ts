'use server';

import { deleteChurchRole, upsertChurchRole } from '@sundae/app-churches/queries';
import { RoleValidation } from '@sundae/app-organizations/validations';
import type { PermissionSet } from '@sundae/libs/registry';
import { revalidatePath } from 'next/cache';
import { getActiveChurch } from '@/libs/ActiveChurch';
import { churchCan } from '@/libs/ChurchApps';
import { db } from '@/libs/DB';

const requireRoleAdministration = async () => {
  const church = await getActiveChurch();

  if (!(church && (await churchCan('churches.roles', 'write')))) {
    throw new Error('Not allowed to manage this church’s roles');
  }

  return church;
};

/**
 * Creates a church role or replaces what it grants.
 *
 * Saving the `member` role is how a church decides what a plain member may
 * do; `admin` is refused, since an administrator holds everything.
 * @param input Role name and the permissions it carries.
 * @throws {Error} When the role may not be managed, or the name is built in and fixed.
 */
export const saveChurchRoleAction = async (input: { name: string; permissions: PermissionSet }) => {
  const church = await requireRoleAdministration();
  const { name, permissions } = RoleValidation.parse(input);

  await upsertChurchRole({ db, churchId: church.id, name, permissions });

  revalidatePath('/dashboard', 'layout');
};

/**
 * Deletes a custom church role, moving whoever held it back to `member`.
 * @param name Role to delete.
 * @throws {Error} When the role may not be managed, or the name is built in.
 */
export const deleteChurchRoleAction = async (name: string) => {
  const church = await requireRoleAdministration();

  await deleteChurchRole({ db, churchId: church.id, name });

  revalidatePath('/dashboard', 'layout');
};
