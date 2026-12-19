import { OrganizationUsers } from '@sundae/app-organizations/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { appMenus, organizationUsersSection } from '@/libs/AppMenus';
import { auth } from '@/libs/Auth';
import { redirect } from '@/libs/I18nNavigation';
import { inviteMemberAction, removeMemberAction } from '@/libs/OrganizationActions';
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
  const [organization, canInvite, canRemove] = await Promise.all([
    organizationId
      ? auth.api.getFullOrganization({ headers: requestHeaders, query: { organizationId } })
      : null,
    organizationCan('invitation', 'create'),
    organizationCan('member', 'delete'),
  ]);

  return (
    <OrganizationUsers
      organizationPath={organizationPath}
      organization={
        organization && {
          id: organization.id,
          name: organization.name,
          members: organization.members.map(({ id, role, user }) => ({
            id,
            role,
            user: { name: user.name, email: user.email, image: user.image },
          })),
        }
      }
      roles={canInvite ? await listOrganizationRolesAction() : []}
      actions={{
        invite: canInvite ? inviteMemberAction : undefined,
        removeMember: canRemove ? removeMemberAction : undefined,
      }}
    />
  );
}
