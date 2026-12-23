'use client';

import { OrganizationDashboard } from '@sundae/app-organizations/ui/web';
import hillside from '@sundae/first-light/hillside.svg';
import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';
import {
  createOrganizationAction,
  selectOrganizationAction,
  updateOrganizationAction,
} from '@/libs/OrganizationActions';
import { readOrganizationMetadata, readOrganizationPreferences } from '@/libs/OrganizationMetadata';
import { imageSource, toStorageKey } from '@/libs/StoragePaths';

export function OrganizationDashboardHost(props: {
  organizationId: string | null;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const { data: organizations, refetch, isPending } = authClient.useListOrganizations();
  const active = organizations?.find((item) => item.id === props.organizationId);
  const { timeZone, weekStart } = readOrganizationPreferences(
    readOrganizationMetadata(active?.metadata),
  );

  // A stored logo is a storage key; the form turns a newly chosen one into a
  // data URL, which previews as it is and reaches the action unchanged.
  const listed = (organizations ?? []).map((item) => ({ ...item, logo: imageSource(item.logo) }));

  async function select(organizationId: string) {
    router.push(await selectOrganizationAction(organizationId));
    return {};
  }

  return (
    <OrganizationDashboard
      key={props.organizationId}
      loading={isPending}
      illustration={hillside.src}
      organizations={listed}
      activeOrganizationId={props.organizationId}
      settings={
        active && props.canUpdate
          ? {
              name: active.name,
              slug: active.slug,
              timeZone,
              weekStart,
              logo: imageSource(active.logo),
            }
          : undefined
      }
      actions={{
        create: async (input) => {
          const result = await createOrganizationAction(input);
          if (result.id) {
            await refetch();
            await select(result.id);
          }
          return result;
        },
        update: async (input) => {
          if (!active) {
            return { error: {} };
          }
          const result = await updateOrganizationAction(active.id, {
            ...input,
            logo: toStorageKey(input.logo),
          });
          if (!result.error) {
            await refetch();
            router.refresh();
          }
          return result;
        },
      }}
    />
  );
}
