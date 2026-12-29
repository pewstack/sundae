import { setRequestLocale } from 'next-intl/server';
import { MusicHistoryHost } from '@/components/MusicHistoryHost';
import { getMusicHistory } from '@/libs/PlannerAccess';

export default async function MusicHistoryPage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  return <MusicHistoryHost {...await getMusicHistory(params)} />;
}
