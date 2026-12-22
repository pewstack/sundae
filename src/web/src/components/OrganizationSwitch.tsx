'use client';

import { OrganizationSwitcher } from '@sundae/app-organizations/ui/web';
import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';
import { selectOrganizationAction } from '@/libs/OrganizationActions';

export function OrganizationSwitch(props: { organizationId: string | null }) {
  const router = useRouter();
  const { data: organizations, isPending } = authClient.useListOrganizations();
  const active = organizations?.find((item) => item.id === props.organizationId);

  async function setActive(organizationId: string) {
    router.push(await selectOrganizationAction(organizationId));
    return {};
  }

  return (
    <OrganizationSwitcher
      organizations={organizations ?? []}
      active={active}
      dirty={() =>
        Boolean(document.querySelector('[data-slot="workspace-content"] [data-unsaved="true"]'))
      }
      disabled={isPending}
      setActive={setActive}
      onCreate={() => {
        router.push('/onboarding?step=organization');
      }}
    />
  );
}
