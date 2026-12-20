import { churchMemberPreviews } from '@sundae/app-churches/queries';
import { setRequestLocale } from 'next-intl/server';
import { ChurchDashboardHost } from '@/components/ChurchDashboardHost';
import { getActiveChurch, getChurches } from '@/libs/ActiveChurch';
import { churchesSection } from '@/libs/AppMenus';
import { createChurchAction } from '@/libs/ChurchActions';
import { db } from '@/libs/DB';
import { getOrganizationId, organizationCan } from '@/libs/OrganizationPermissions';

export default async function ChurchesPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const [organizationId, churches, active, canCreate, canViewMembers] = await Promise.all([
    getOrganizationId(),
    getChurches(),
    getActiveChurch(),
    organizationCan('churches.settings', 'write'),
    organizationCan('churches.members', 'read'),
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
          path: `${churchesSection.path}/${church.id}`,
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
      actions={{ createChurch: createChurchAction }}
    />
  );
}
