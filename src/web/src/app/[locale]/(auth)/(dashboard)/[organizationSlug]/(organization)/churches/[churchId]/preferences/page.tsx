import { getChurchPreferences } from '@sundae/app-churches/queries';
import { ChurchPreferences } from '@sundae/app-churches/ui/web';
import { allows } from '@sundae/libs/registry';
import { setRequestLocale } from 'next-intl/server';
import { churchesSection } from '@/libs/AppMenus';
import { updateChurchAction } from '@/libs/ChurchActions';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';
import { imageSource } from '@/libs/StoragePaths';

export default async function ChurchPreferencesPage(props: {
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
  if (!settings || !allows(settings.permissions, { 'churches.settings': ['read'] })) {
    return redirect({ href: settings ? detailPath : listPath, locale });
  }
  const church = await getChurchPreferences({ db, churchId });
  if (!church) {
    return redirect({ href: listPath, locale });
  }
  const canUpdate = allows(settings.permissions, { 'churches.settings': ['write'] });
  return (
    <ChurchPreferences
      key={church.id}
      church={{ ...church, logo: imageSource(church.logo) }}
      actions={canUpdate ? { update: updateChurchAction.bind(null, target) } : undefined}
    />
  );
}
