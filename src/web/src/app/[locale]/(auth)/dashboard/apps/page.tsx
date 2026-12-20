import { ChurchAppControls } from '@sundae/app-churches/ui/web';
import { OrganizationApps } from '@sundae/app-organizations/ui/web';
import { allows } from '@sundae/libs/registry';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AppIcon, appColor } from '@/components/AppAppearance';
import { getActiveChurch } from '@/libs/ActiveChurch';
import { appMenus, churchesSection } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import { setChurchAppAction } from '@/libs/ChurchActions';
import { getChurchSettings } from '@/libs/ChurchApps';
import { getOrganizationId } from '@/libs/OrganizationPermissions';

export default async function AppsPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const [t, church, organizationId] = await Promise.all([
    getTranslations(),
    getActiveChurch(),
    getOrganizationId(),
  ]);
  const settings = church && (await getChurchSettings(church.id));
  const canManage = !!settings && allows(settings.permissions, { 'churches.apps': ['write'] });
  const running = new Set(settings?.apps.map((app) => app.id));

  return (
    <OrganizationApps
      church={settings ? { name: settings.church.name, canManage } : undefined}
      setup={{
        hasOrganization: !!organizationId,
        path: organizationId ? churchesSection.path : appMenus.organizations.path,
      }}
      apps={appCatalog.apps
        .filter((app) => !app.required)
        .map((app) => {
          const name = t(app.nameTransKey);
          return {
            id: app.id,
            name,
            description: t(app.descriptionTransKey),
            color: appColor(app.appearance?.accent),
            icon: <AppIcon name={app.appearance?.icon} />,
            controls: settings && (
              <ChurchAppControls
                churchId={settings.church.id}
                app={{ id: app.id, name, enabled: running.has(app.id) }}
                setChurchApp={canManage ? setChurchAppAction : undefined}
              />
            ),
          };
        })}
    />
  );
}
