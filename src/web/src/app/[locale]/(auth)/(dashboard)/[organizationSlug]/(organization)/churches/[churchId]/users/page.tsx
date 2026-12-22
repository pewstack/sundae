import {
  listAssignableChurchMembers,
  listChurchMembers,
  listChurchRoles,
} from '@sundae/app-churches/queries';
import { ChurchUsers } from '@sundae/app-churches/ui/web';
import { allows } from '@sundae/libs/registry';
import { setRequestLocale } from 'next-intl/server';
import { churchesSection } from '@/libs/AppMenus';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import {
  addChurchMemberAction,
  changeChurchMemberRoleAction,
  removeChurchMemberAction,
} from '@/libs/ChurchMemberActions';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';

export default async function ChurchUsersPage(props: {
  params: Promise<DashboardParams & { churchId: string }>;
}) {
  const params = await props.params;
  const { locale, churchId } = params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { organizationRoot, organizationId } = await getWorkspace(params);
  const listPath = organizationPath(organizationRoot, churchesSection.path);
  if (!organizationId) {
    return redirect({ href: listPath, locale });
  }
  const target = { organizationId, churchId };
  const settings = await getChurchSettings(target);
  const detailPath = `${listPath}/${churchId}`;
  if (!settings || !allows(settings.permissions, { 'churches.members': ['read'] })) {
    return redirect({ href: settings ? detailPath : listPath, locale });
  }
  const canManage = allows(settings.permissions, { 'churches.members': ['write'] });
  const session = await getSession();
  const [members, candidates, roles] = await Promise.all([
    listChurchMembers({ db, churchId }),
    canManage ? listAssignableChurchMembers({ db, organizationId, churchId }) : [],
    listChurchRoles({ db, churchId }),
  ]);

  return (
    <ChurchUsers
      listPath={listPath}
      members={members.map(({ name, email, image, ...member }) => ({
        ...member,
        isCurrentUser: member.userId === session?.user.id,
        user: { name, email, image },
      }))}
      candidates={candidates.map(({ name, email, image, ...candidate }) => ({
        ...candidate,
        user: { name, email, image },
      }))}
      roles={roles.map((role) => role.name)}
      actions={{
        add: canManage ? addChurchMemberAction.bind(null, target) : undefined,
        remove: canManage ? removeChurchMemberAction.bind(null, target) : undefined,
        changeRole: canManage ? changeChurchMemberRoleAction.bind(null, target) : undefined,
      }}
    />
  );
}
