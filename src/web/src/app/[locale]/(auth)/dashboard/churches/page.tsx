import { listChurchesForUser } from '@sundae/app-churches/store';
import { headers } from 'next/headers';
import { ChurchDashboard } from '@/components/ChurchDashboard';
import { getActiveChurch, managesChurch } from '@/libs/ActiveChurch';
import { appCatalog } from '@/libs/Apps';
import { auth } from '@/libs/Auth';
import { getEnabledApps } from '@/libs/ChurchApps';
import { db } from '@/libs/DB';

export default async function ChurchesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId ?? null;
  const churches =
    session && organizationId
      ? await listChurchesForUser({ db, organizationId, userId: session.user.id })
      : [];

  const activeChurch = await getActiveChurch();
  const enabledApps = await getEnabledApps();
  const running = new Set(enabledApps.map((app) => app.id));

  return (
    <ChurchDashboard
      churches={churches}
      activeChurchId={activeChurch?.id ?? null}
      canManage={activeChurch !== null && managesChurch(activeChurch.role)}
      hasOrganization={organizationId !== null}
      apps={appCatalog.apps
        // Required apps carry the platform and cannot be switched, so church
        // settings stay a list of the apps a church actually chooses
        .filter((app) => app.required !== true)
        .map((app) => ({
          id: app.id,
          nameTransKey: app.nameTransKey,
          descriptionTransKey: app.descriptionTransKey,
          enabled: running.has(app.id),
        }))}
    />
  );
}
