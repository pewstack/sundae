import { getTranslations } from 'next-intl/server';
import type { appCatalog } from '@/libs/Apps';

type OfferedApp = (typeof appCatalog.apps)[number];

/**
 * Lists what the given apps let a role be granted, ready to render.
 *
 * Each app owns its own catalogue, so the shell resolves the labels, the same
 * way it does for app names on the churches dashboard.
 * @param apps - Apps whose resources to list, usually the ones a church runs.
 * @returns Every declared resource with its translated title and description.
 */
export const roleResourcesFor = async (apps: readonly OfferedApp[]) => {
  const t = await getTranslations();

  return apps.flatMap((app) =>
    (app.permissions ?? []).map((permission) => ({
      key: permission.key,
      group: t(app.nameTransKey),
      groupId: app.id,
      icon: app.appearance?.icon,
      actions: permission.actions,
      title: t(permission.titleTransKey),
      description: t(permission.descrTransKey),
    })),
  );
};
