import { churchOwnerType } from '@sundae/app-churches/storage';
import { findOrganizationMembership } from '@sundae/app-organizations/queries';
import { organizationOwnerType } from '@sundae/app-organizations/storage';
import { songFileResource, songReportResource } from '@sundae/app-songs/contracts';
import { canReadSongFile } from '@sundae/app-songs/queries';
import { buildObjectKey } from '@sundae/libs/storage/keys';
import type { ObjectKeyParts } from '@sundae/libs/storage/keys';
import { getChurchInOrganization } from '@/libs/ActiveChurch';
import { getSession } from '@/libs/Auth';
import { db } from '@/libs/DB';
import { getSongsChurchAccess } from '@/libs/SongsAccess';

/** Who is asking for an object, once the ownership chain in its key admits them. */
type ObjectReader = { userId: string; organizationId: string; churchId?: string };

/** Whether this reader may have this object, beyond belonging to what owns it. */
type ResourceRule = (options: {
  reader: ObjectReader;
  parts: ObjectKeyParts;
  params: URLSearchParams;
}) => boolean | Promise<boolean>;

/**
 * What each kind of object asks beyond its owner, keyed by the `resource`
 * segment of its key.
 *
 * Ownership is only ever half the answer. A logo is shown to everyone who can
 * reach the organization or church wearing it, so it asks nothing further;
 * anything private — an attachment a member uploads, a document only some
 * roles may open — adds its rule here and reads whatever permission or grant
 * decides it. A resource with no entry is refused, so a new kind of object
 * opts in rather than inheriting the most generous rule in the file.
 */
const resourceRules: Record<string, ResourceRule> = {
  logo: () => true,
  [songReportResource]: async ({ reader }) => {
    if (!reader.churchId) {
      return false;
    }
    const access = await getSongsChurchAccess({ ...reader, churchId: reader.churchId });
    return Boolean(access?.canEdit);
  },
  [songFileResource]: async ({ reader, parts, params }) => {
    if (!reader.churchId) {
      return false;
    }
    const access = await getSongsChurchAccess({ ...reader, churchId: reader.churchId });
    if (!access) {
      return false;
    }
    const collectionId = params.get('collectionId');
    const entryId = params.get('entryId');
    return await canReadSongFile({
      ...access,
      objectKey: buildObjectKey(parts),
      chart: {
        revisionId: params.get('revisionId'),
        pin: collectionId === null && entryId === null ? undefined : { collectionId, entryId },
      },
    });
  },
};

/**
 * Decides whether the signed-in user may read one stored object.
 *
 * The ownership chain is checked from the key alone, so it holds for every
 * object an app writes without this knowing what any of them are: an
 * organization's objects are its members' to reach, and a church's are reached
 * by whoever may reach that church. A chain it does not recognise is refused,
 * which makes a new kind of owner opt in here rather than leak by default.
 * The resource's own rule then decides the object itself.
 * @param parts - The key, already read into its parts.
 * @param params - Context for resources opened through a particular chart or collection.
 * @returns Whether the object may be served.
 */
export const canReadObject = async (parts: ObjectKeyParts, params: URLSearchParams) => {
  const rule = Object.hasOwn(resourceRules, parts.resource)
    ? resourceRules[parts.resource]
    : undefined;
  const [organization, church, ...rest] = parts.owners;
  if (!rule || organization?.type !== organizationOwnerType || rest.length > 0) {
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

  if (church) {
    const reachable =
      church.type === churchOwnerType &&
      (await getChurchInOrganization(organization.id, church.id)) !== null;
    if (!reachable) {
      return false;
    }
  }

  return await rule({
    reader: { userId: session.user.id, organizationId: organization.id, churchId: church?.id },
    parts,
    params,
  });
};
