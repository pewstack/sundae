import { Button } from '@sundae/design-system/components/button';
import { WorkspaceIllustration } from '@sundae/design-system/components/workspace';
import hillside from '@sundae/first-light/hillside.svg';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { churchesSection } from '@/libs/AppMenus';
import { canReadChurchSettings, getDashboardApps } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { churchPath, organizationPath } from '@/libs/DashboardPaths';
import { Link, redirect } from '@/libs/I18nNavigation';

/**
 * Opens the first app the church runs. The church itself has no landing page:
 * everything scoped to it is an app, and its configuration lives in settings.
 * @param props Route context.
 * @param props.params Locale and workspace slugs supplied by the route.
 * @returns A redirect to the church's own work, or a page explaining there is none.
 */
export default async function ChurchPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const { locale } = params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { organizationRoot, churchRoot, church } = await getWorkspace(params);
  const [app] = await getDashboardApps(church);
  if (app) {
    return redirect({ href: churchPath(churchRoot, app.path), locale });
  }
  const t = await getTranslations('DashboardLayout');
  const settingsPath =
    church && (await canReadChurchSettings(church))
      ? organizationPath(organizationRoot, `${churchesSection.path}/${church.id}`)
      : null;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
      <WorkspaceIllustration src={hillside.src} className="w-full max-w-sm rounded-lg" />
      <p className="text-heading-2 text-heading">{t('no_apps_title')}</p>
      <p className="max-w-sm text-subtle-foreground">{t('no_apps_description')}</p>
      {settingsPath && church && (
        <Button asChild>
          <Link href={settingsPath}>{t('no_apps_action', { name: church.name })}</Link>
        </Button>
      )}
    </div>
  );
}
