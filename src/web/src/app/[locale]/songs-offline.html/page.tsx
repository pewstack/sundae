import { songsApp } from '@sundae/app-songs/definition';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { SongsReaderHost } from '@/components/SongsReaderHost';
import { appCatalog } from '@/libs/Apps';

export const metadata = { robots: { index: false, follow: false } };

export default async function SongsReaderPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  if (!appCatalog.offers(songsApp.id)) {
    notFound();
  }
  return <SongsReaderHost />;
}
