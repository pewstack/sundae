import { songsApp } from '@sundae/app-songs/definition';
import { allows } from '@sundae/libs/registry';
import { notFound } from 'next/navigation';
import { appCatalog } from '@/libs/Apps';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';

export async function getSongsAccess(params: DashboardParams) {
  if (!appCatalog.offers(songsApp.id)) {
    notFound();
  }
  const { church } = await getWorkspace(params);
  const session = await getDashboardSession(params.locale);
  if (!church) {
    notFound();
  }
  const settings = await getChurchSettings({
    organizationId: church.organizationId,
    churchId: church.id,
  });
  const resource = songsApp.permissions[0].key;
  if (
    !settings?.apps.some((app) => app.id === songsApp.id) ||
    !allows(settings.permissions, { [resource]: ['read'] })
  ) {
    notFound();
  }

  return {
    canEdit: allows(settings.permissions, { [resource]: ['write'] }),
    storageKey: `sundae.songs.v1.${session.user.id}.${settings.church.id}`,
  };
}
