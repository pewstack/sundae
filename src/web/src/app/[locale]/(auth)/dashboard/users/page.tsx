import { listChurchMemberships } from '@sundae/app-churches/queries';
import { OrganizationUsers } from '@sundae/app-organizations/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { getChurches } from '@/libs/ActiveChurch';
import { appMenus, organizationUsersSection } from '@/libs/AppMenus';
import { auth, getSession } from '@/libs/Auth';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';
import {
  assignChurchAction,
  changeMemberRoleAction,
  cancelInvitationAction,
  inviteMemberAction,
  removeMemberAction,
} from '@/libs/OrganizationActions';
import {
  canOpenOrganizationSection,
  getOrganizationId,
  organizationCan,
} from '@/libs/OrganizationPermissions';
import { listOrganizationRolesAction } from '@/libs/OrganizationRoleActions';

export default async function UsersPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const organizationPath = appMenus.organizations.path;
  if (!(await canOpenOrganizationSection(organizationUsersSection))) {
    return redirect({ href: organizationPath, locale });
  }

  const [organizationId, requestHeaders] = await Promise.all([getOrganizationId(), headers()]);
  const [
    organization,
    canInvite,
    canRemove,
    canCancel,
    canUpdate,
    canAssign,
    canReadChurches,
    session,
  ] = await Promise.all([
    organizationId
      ? auth.api.getFullOrganization({ headers: requestHeaders, query: { organizationId } })
      : null,
    organizationCan('invitation', 'create'),
    organizationCan('member', 'delete'),
    organizationCan('invitation', 'cancel'),
    organizationCan('member', 'update'),
    organizationCan('churches.members', 'write'),
    organizationCan('churches.members', 'read'),
    getSession(),
  ]);

  const churches = canReadChurches ? await getChurches() : undefined;
  const memberships =
    organization && churches
      ? Object.groupBy(
          await listChurchMemberships({
            db,
            organizationId: organization.id,
            churchIds: churches.map((item) => item.id),
          }),
          (row) => row.userId,
        )
      : undefined;
  return (
    <OrganizationUsers
      organizationPath={organizationPath}
      organization={
        organization && {
          id: organization.id,
          name: organization.name,
          churches: churches?.map(({ id, name }) => ({ id, name })),
          invitations: canInvite
            ? organization.invitations
                .filter((item) => item.status === 'pending' && item.expiresAt > new Date())
                .map(({ id, email, role }) => ({ id, email, role: role ?? 'member' }))
            : [],
          members: organization.members.map(({ id, role, user, createdAt }) => ({
            createdAt,
            isCurrentUser: user.id === session?.user.id,
            churches: memberships
              ? (memberships[user.id] ?? []).map((church) => ({ id: church.id, name: church.name }))
              : undefined,
            id,
            role,
            user: { name: user.name, email: user.email, image: user.image },
          })),
        }
      }
      roles={canInvite || canUpdate ? await listOrganizationRolesAction() : []}
      actions={{
        changeRole: canUpdate ? changeMemberRoleAction : undefined,
        assignChurch: canReadChurches && canAssign ? assignChurchAction : undefined,
        cancelInvitation: canCancel ? cancelInvitationAction : undefined,
        invite: canInvite ? inviteMemberAction : undefined,
        removeMember: canRemove ? removeMemberAction : undefined,
      }}
    />
  );
}
