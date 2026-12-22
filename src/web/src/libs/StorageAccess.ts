import { churchOwnerType } from '@sundae/app-churches/storage';
import { findOrganizationMembership } from '@sundae/app-organizations/queries';
import { organizationOwnerType } from '@sundae/app-organizations/storage';
import type { ObjectKeyParts } from '@sundae/libs/storage/keys';
import { getChurchInOrganization } from '@/libs/ActiveChurch';
import { getSession } from '@/libs/Auth';
import { db } from '@/libs/DB';

/**
 * Decides whether the signed-in user may read one stored object.
 *
 * The decision is made from the ownership chain in the key alone, so it holds
 * for every object an app writes without this knowing what any of them are:
 * an organization's objects are its members' to read, and a church's are read
 * by whoever may reach that church. A chain it does not recognise is refused,
 * which makes a new kind of owner opt in here rather than leak by default.
 * @param parts The key, already read into its parts.
 * @returns Whether the object may be served.
 */
export const canReadObject = async (parts: ObjectKeyParts) => {
  const [organization, church, ...rest] = parts.owners;
  if (organization?.type !== organizationOwnerType || rest.length > 0) {
    return false;
  }

  const session = await getSession();
  if (!session) {
    return false;
  }

  const membership = await findOrganizationMembership({
    db,
    organizationId: organization.id,
    userId: session.user.id,
  });
  if (!membership) {
    return false;
  }

  if (!church) {
    return true;
  }

  return (
    church.type === churchOwnerType &&
    (await getChurchInOrganization(organization.id, church.id)) !== null
  );
};
