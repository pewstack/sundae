import { churchesSection } from '@/libs/AppMenus';
import type { DashboardParams } from '@/libs/DashboardContext';
import { organizationPath, workspaceRoot } from '@/libs/DashboardPaths';
import { redirect } from '@/libs/I18nNavigation';

export default async function ChurchPermissionsRedirectPage(props: {
  params: Promise<DashboardParams & { churchId: string }>;
}) {
  const { locale, organizationSlug, churchId } = await props.params;
  const root = organizationSlug ? workspaceRoot(organizationSlug) : null;
  return redirect({
    href: organizationPath(root, `${churchesSection.path}/${churchId}/permissions`),
    locale,
  });
}
