'use client';

import type { OrganizationResult } from '@sundae/app-organizations/contracts';
import { OrganizationDashboard } from '@sundae/app-organizations/ui/web';
import hillside from '@sundae/first-light/hillside.svg';
import * as z from 'zod';
import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';
import { slugify } from '@/libs/Slug';

const metadataSchema = z.record(z.string(), z.unknown());

export function OrganizationDashboardHost(props: {
  organizationId: string | null;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const { data: organizations, refetch, isPending } = authClient.useListOrganizations();
  const active = organizations?.find((item) => item.id === props.organizationId);
  const raw: unknown = active?.metadata;
  const metadata = metadataSchema.parse(typeof raw === 'string' ? JSON.parse(raw) : (raw ?? {}));
  const timeZone = typeof metadata.timeZone === 'string' ? metadata.timeZone : 'UTC';
  const weekStart = metadata.weekStart === 'monday' ? 'monday' : 'sunday';

  async function refresh() {
    await refetch();
    router.refresh();
  }

  return (
    <OrganizationDashboard
      key={props.organizationId}
      loading={isPending}
      illustration={hillside.src}
      organizations={organizations ?? []}
      activeOrganizationId={props.organizationId}
      settings={
        active && props.canUpdate
          ? { name: active.name, slug: active.slug, timeZone, weekStart, logo: active.logo ?? null }
          : undefined
      }
      actions={{
        create: async (input) => {
          const base = slugify(input.name);
          const attempt = async (slug: string, suffix: number): Promise<OrganizationResult> => {
            const result = await authClient.organization.create({ name: input.name, slug });
            if (!result.error) {
              await refresh();
              return result;
            }
            if (result.error.code !== 'ORGANIZATION_ALREADY_EXISTS') {
              return result;
            }
            return await attempt(`${base}-${suffix}`, suffix + 1);
          };
          return await attempt(base, 2);
        },
        update: async (input) => {
          if (!active) {
            return { error: {} };
          }
          const result = await authClient.organization.update({
            organizationId: active.id,
            data: {
              name: input.name,
              slug: input.slug,
              logo: input.logo,
              metadata: { ...metadata, timeZone: input.timeZone, weekStart: input.weekStart },
            },
          });
          if (!result.error) {
            await refresh();
          }
          return result;
        },
        setActive: async (organizationId) => {
          const result = await authClient.organization.setActive({ organizationId });
          if (!result.error) {
            router.refresh();
          }
          return result;
        },
      }}
    />
  );
}
