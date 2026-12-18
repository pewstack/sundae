import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Hello } from '@/components/Hello';

export default async function DashboardPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const t = await getTranslations('DashboardLayout');

  return (
    <div className="py-5 wrap-anywhere">
      <h1 className="mb-2 text-heading-1 text-heading">{t('dashboard_link')}</h1>
      <Hello />
    </div>
  );
}
