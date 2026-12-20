import { setRequestLocale } from 'next-intl/server';
import { Onboarding } from '@/components/Onboarding';
import { getChurches } from '@/libs/ActiveChurch';
import { getDashboardInvitations, getDashboardSession } from '@/libs/DashboardContext';
import { redirect } from '@/libs/I18nNavigation';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import { getOrganizations } from '@/libs/WorkspaceSelection';

export default async function OnboardingPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { user } = await getDashboardSession(locale);
  const organizations = await getOrganizations(user.id);
  const [organization] = organizations;

  if (!organization) {
    return <Onboarding invitations={await getDashboardInvitations(user)} />;
  }
  if (organizations.length === 1) {
    const [churches, canCreate] = await Promise.all([
      getChurches(organization.id),
      organizationPermissions(organization.id).can('churches.settings', 'write'),
    ]);
    if (canCreate && !churches.length) {
      return <Onboarding organization={organization} />;
    }
  }
  return redirect({ href: '/', locale });
}
