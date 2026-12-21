import { songsApp } from '@sundae/app-songs/definition';
import { createSongsMetadata } from '@sundae/app-songs/ui';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { appCatalog } from '@/libs/Apps';

export async function generateMetadata() {
  const t = await getTranslations('Songs');
  return createSongsMetadata({ t });
}

export default function SongsLayout(props: { children: React.ReactNode }): React.ReactNode {
  if (!appCatalog.offers(songsApp.id)) {
    notFound();
  }
  return props.children;
}
