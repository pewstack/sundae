import { listChurchesForUser } from '@sundae/app-churches/queries';
import { ChurchDashboard } from '@sundae/app-churches/ui/web';
import { getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { getActiveChurch, managesChurch } from '@/libs/ActiveChurch';
import { appCatalog } from '@/libs/Apps';
import { auth } from '@/libs/Auth';
import {
  createChurchAction,
  setActiveChurchAction,
  setChurchAppAction,
} from '@/libs/ChurchActions';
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
  const t = await getTranslations();

  return (
    <ChurchDashboard
      churches={churches}
      activeChurchId={activeChurch?.id ?? null}
      canManage={activeChurch !== null && managesChurch(activeChurch.role)}
      hasOrganization={organizationId !== null}
      apps={appCatalog.apps.map((app) => ({
        id: app.id,
        // Each app owns its own catalogue, so the shell resolves the labels
        name: t(app.nameTransKey),
        description: t(app.descriptionTransKey),
        required: app.required,
        enabled: running.has(app.id),
      }))}
      actions={{
        createChurch: createChurchAction,
        setActiveChurch: setActiveChurchAction,
        setChurchApp: setChurchAppAction,
      }}
    />
  );
}
