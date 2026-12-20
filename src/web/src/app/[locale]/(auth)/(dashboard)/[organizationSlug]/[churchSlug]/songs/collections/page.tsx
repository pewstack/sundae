import { setRequestLocale } from 'next-intl/server';
import { SongsDashboardHost } from '@/components/SongsDashboardHost';
import { getSongsAccess } from '@/libs/SongsAccess';

export default async function SongsCollectionsPage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const access = await getSongsAccess(params);
  return <SongsDashboardHost {...access} section="collections" />;
}
