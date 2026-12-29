'use server';

import {
  listChurchRoles,
  setChurchMembership,
  setChurchMemberRole,
} from '@sundae/app-churches/queries';
import { builtInChurchRoles } from '@sundae/app-churches/roles';
import type { ChurchTarget } from '@/libs/ChurchApps';
import { requireChurchWrite } from '@/libs/ChurchApps';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { db } from '@/libs/DB';

/**
 * Adds an organization member to a church, granting its default role.
 * @param target - Church and organization shown in settings.
 * @param memberId - Organization membership identifier to add.
 */
export const addChurchMemberAction = async (target: ChurchTarget, memberId: string) => {
  const church = await requireChurchWrite(target, 'churches.members');

  await setChurchMembership({
    db,
    organizationId: church.organizationId,
    churchId: church.id,
    memberId,
    assigned: true,
  });

  revalidateDashboard();
};

/**
 * Removes a member's direct membership in the church.
 * @param target - Church and organization shown in settings.
 * @param memberId - Organization membership identifier to remove.
 */
export const removeChurchMemberAction = async (target: ChurchTarget, memberId: string) => {
  const church = await requireChurchWrite(target, 'churches.members');

  await setChurchMembership({
    db,
    organizationId: church.organizationId,
    churchId: church.id,
    memberId,
    assigned: false,
  });

  revalidateDashboard();
};

/**
 * Changes the role a member holds in the church.
 * @param target - Church and organization shown in settings.
 * @param input - Membership and role to grant.
 * @param input.memberId - Organization membership identifier to change.
 * @param input.role - Built-in or custom church role to grant.
 */
export const changeChurchMemberRoleAction = async (
  target: ChurchTarget,
  input: { memberId: string; role: string },
) => {
  const church = await requireChurchWrite(target, 'churches.members');
  const roles = await listChurchRoles({ db, churchId: church.id });
  const grantable = new Set([...builtInChurchRoles, ...roles.map((role) => role.name)]);
  if (!grantable.has(input.role)) {
    throw new Error('Role unavailable');
  }

  await setChurchMemberRole({
    db,
    organizationId: church.organizationId,
    churchId: church.id,
    memberId: input.memberId,
    role: input.role,
  });

  revalidateDashboard();
};
