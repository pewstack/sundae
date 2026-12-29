import type { DashboardParams } from '@/libs/DashboardContext';
import { organizationPath, workspaceRoot } from '@/libs/DashboardPaths';
import { redirect } from '@/libs/I18nNavigation';

/**
 * Sends a settings URL that still names a church to the organization that owns it.
 *
 * Settings moved out of the church workspace, so the church segment carries no
 * meaning here. The destination verifies the organization, which leaves this
 * page without a session of its own.
 * @param section - Organization section the church URL used to mirror.
 * @returns A page that redirects and renders nothing.
 */
export function createSettingsRedirect(section: (params: DashboardParams) => string) {
  return async function SettingsRedirectPage(props: { params: Promise<DashboardParams> }) {
    const params = await props.params;
    const root = params.organizationSlug ? workspaceRoot(params.organizationSlug) : null;
    return redirect({ href: organizationPath(root, section(params)), locale: params.locale });
  };
}
