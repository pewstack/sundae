import { setRequestLocale } from 'next-intl/server';
import { Onboarding } from '@/components/Onboarding';
import { getChurches } from '@/libs/ActiveChurch';
import { getDashboardInvitations, getDashboardSession } from '@/libs/DashboardContext';
import { redirect } from '@/libs/I18nNavigation';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import { getOrganizations } from '@/libs/WorkspaceSelection';

export default async function OnboardingPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ organizationId?: string; step?: string }>;
}) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { user } = await getDashboardSession(locale);
  const { organizationId, step } = await props.searchParams;
  const organizations = await getOrganizations(user.id);
  const [only] = organizations;

  if (!only || step === 'organization') {
    return <Onboarding invitations={await getDashboardInvitations(user)} />;
  }

  // An explicit organizationId resumes the church step for that organization
  // after creating it; otherwise a single organization still needs no choice.
  let organization: (typeof organizations)[number] | undefined;
  if (organizationId) {
    organization = organizations.find((item) => item.id === organizationId);
  } else if (organizations.length === 1) {
    organization = only;
  }
  if (organization) {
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
