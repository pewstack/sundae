import { setRequestLocale } from 'next-intl/server';
import { OverviewHost } from '@/components/OverviewHost';
import { getOverviewAccess } from '@/libs/PlannerAccess';

export default async function OverviewPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const { from, to, type, compare } = await props.searchParams;
  const access = await getOverviewAccess(params, {
    from: typeof from === 'string' ? from : undefined,
    to: typeof to === 'string' ? to : undefined,
    serviceTypeId: typeof type === 'string' ? type : undefined,
    compare: compare === '1',
  });
  return <OverviewHost {...access} />;
}
