import { churchMemberPreviews } from '@sundae/app-churches/queries';
import { setRequestLocale } from 'next-intl/server';
import { ChurchDashboardHost } from '@/components/ChurchDashboardHost';
import { getChurches } from '@/libs/ActiveChurch';
import { churchesSection } from '@/libs/AppMenus';
import { createChurchAction } from '@/libs/ChurchActions';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { organizationPermissions } from '@/libs/OrganizationPermissions';

export default async function ChurchesPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const { locale } = params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const {
    organizationRoot,
    organizationId,
    church: active,
  } = await getWorkspace(params, churchesSection.path);
  const { can } = organizationPermissions(organizationId);
  const [churches, canCreate, canViewMembers] = await Promise.all([
    getChurches(organizationId),
    can('churches.settings', 'write'),
    can('churches.members', 'read'),
  ]);
  const previews =
    organizationId && canViewMembers && churches.length
      ? await churchMemberPreviews({ db, organizationId })
      : undefined;
  return (
    <ChurchDashboardHost
      churches={churches.map((church) => {
        const members = previews?.[church.id] ?? [];
        return {
          ...church,
          path: organizationPath(organizationRoot, `${churchesSection.path}/${church.id}`),
          members: previews
            ? {
                count: members[0]?.count ?? 0,
                portraits: members.map(({ name, image }) => ({ name, image })),
              }
            : undefined,
        };
      })}
      activeChurchId={active?.id ?? null}
      canCreate={canCreate}
      hasOrganization={organizationId !== null}
      actions={{ createChurch: createChurchAction.bind(null, { organizationId, locale }) }}
    />
  );
}
