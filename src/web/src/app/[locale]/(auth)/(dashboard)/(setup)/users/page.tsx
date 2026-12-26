import { listChurchMemberships } from '@sundae/app-churches/queries';
import { listPendingInvitations } from '@sundae/app-organizations/queries';
import { OrganizationUsers } from '@sundae/app-organizations/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { getChurches } from '@/libs/ActiveChurch';
import { appMenus, organizationUsersSection } from '@/libs/AppMenus';
import { auth, getSession } from '@/libs/Auth';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';
import { invitationLink } from '@/libs/InvitationEmail';
import {
  assignChurchAction,
  changeMemberRoleAction,
  cancelInvitationAction,
  inviteMemberAction,
  removeMemberAction,
} from '@/libs/OrganizationActions';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import { listOrganizationRolesAction } from '@/libs/OrganizationRoleActions';

export default async function UsersPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const { locale } = params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { organizationRoot, organizationId } = await getWorkspace(
    params,
    organizationUsersSection.path,
  );
  const { can, canOpen } = organizationPermissions(organizationId);
  const organizationHome = organizationPath(organizationRoot, appMenus.organizations.path);
  if (!(await canOpen(organizationUsersSection))) {
    return redirect({ href: organizationHome, locale });
  }

  const requestHeaders = await headers();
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
    can('invitation', 'create'),
    can('member', 'delete'),
    can('invitation', 'cancel'),
    can('member', 'update'),
    can('churches.members', 'write'),
    can('churches.members', 'read'),
    getSession(),
  ]);

  const invitations =
    organization && canInvite
      ? await listPendingInvitations({ db, organizationId: organization.id })
      : [];
  const churches = canReadChurches ? await getChurches(organizationId) : undefined;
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
      key={organizationId}
      organizationPath={organizationHome}
      organization={
        organization && {
          id: organization.id,
          name: organization.name,
          churches: churches?.map(({ id, name }) => ({ id, name })),
          invitations: invitations.map(({ id, email, role }) => ({
            id,
            email,
            role: role ?? 'member',
            link: invitationLink(id, locale),
          })),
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
      roles={
        organizationId && (canInvite || canUpdate)
          ? await listOrganizationRolesAction(organizationId)
          : []
      }
      actions={
        organizationId
          ? {
              changeRole: canUpdate ? changeMemberRoleAction.bind(null, organizationId) : undefined,
              assignChurch:
                canReadChurches && canAssign
                  ? assignChurchAction.bind(null, organizationId)
                  : undefined,
              cancelInvitation: canCancel
                ? cancelInvitationAction.bind(null, organizationId)
                : undefined,
              invite: canInvite
                ? inviteMemberAction.bind(null, { organizationId, locale })
                : undefined,
              removeMember: canRemove ? removeMemberAction.bind(null, organizationId) : undefined,
            }
          : {}
      }
    />
  );
}
