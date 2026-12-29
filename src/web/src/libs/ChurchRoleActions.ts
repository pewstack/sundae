'use server';

import { deleteChurchRole, upsertChurchRole } from '@sundae/app-churches/queries';
import { RoleValidation } from '@sundae/app-organizations/validations';
import type { PermissionSet } from '@sundae/libs/registry';
import type { ChurchTarget } from '@/libs/ChurchApps';
import { requireChurchWrite } from '@/libs/ChurchApps';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { db } from '@/libs/DB';

/**
 * Creates a church role or replaces what it grants.
 *
 * Saving the `member` role is how a church decides what a plain member may
 * do; `admin` is refused, since an administrator holds everything.
 * @param target - Church and organization shown in settings.
 * @param input - Role name and the permissions it carries.
 * @throws {Error} When the role may not be managed, or the name is built in and fixed.
 */
export const saveChurchRoleAction = async (
  target: ChurchTarget,
  input: { name: string; permissions: PermissionSet },
) => {
  const church = await requireChurchWrite(target, 'churches.roles');
  const { name, permissions } = RoleValidation.parse(input);

  await upsertChurchRole({ db, churchId: church.id, name, permissions });

  revalidateDashboard();
};

/**
 * Deletes a custom church role, moving whoever held it back to `member`.
 * @param target - Church and organization shown in settings.
 * @param name - Role to delete.
 * @throws {Error} When the role may not be managed, or the name is built in.
 */
export const deleteChurchRoleAction = async (target: ChurchTarget, name: string) => {
  const church = await requireChurchWrite(target, 'churches.roles');

  await deleteChurchRole({ db, churchId: church.id, name });

  revalidateDashboard();
};
