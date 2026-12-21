import { ChurchDetails } from '@sundae/app-churches/ui/web';
import { allows } from '@sundae/libs/registry';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { churchesSection } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import { setChurchAppAction, setChurchTimezoneAction } from '@/libs/ChurchActions';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPath } from '@/libs/DashboardPaths';
import { redirect } from '@/libs/I18nNavigation';

export default async function ChurchDetailsPage(props: {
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
  if (!settings) {
    return redirect({ href: listPath, locale });
  }
  const { church, apps, permissions } = settings;
  const canManageSettings = allows(permissions, { 'churches.settings': ['write'] });
  const canManageApps = allows(permissions, { 'churches.apps': ['write'] });
  const running = new Set(apps.map((app) => app.id));
  const t = await getTranslations();
  return (
    <ChurchDetails
      key={church.id}
      listPath={listPath}
      church={{
        id: church.id,
        name: church.name,
        timezone: church.timezone,
        role: church.role,
        inherited: church.inherited,
      }}
      setChurchTimezone={canManageSettings ? setChurchTimezoneAction.bind(null, target) : undefined}
      apps={appCatalog.apps
        .filter((app) => !app.required)
        .map((app) => ({
          id: app.id,
          name: t(app.nameTransKey),
          description: t(app.descriptionTransKey),
          enabled: running.has(app.id),
        }))}
      setChurchApp={canManageApps ? setChurchAppAction.bind(null, target) : undefined}
    />
  );
}
