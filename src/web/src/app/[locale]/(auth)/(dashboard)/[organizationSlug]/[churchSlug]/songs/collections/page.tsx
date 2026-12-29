import { SongsDashboardHost } from '@/components/SongsDashboardHost';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getSongsAccess } from '@/libs/SongsAccess';

export default async function SongsCollectionsPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const access = await getSongsAccess(params);
  return <SongsDashboardHost {...access} section="collections" />;
}
