import { songsApp } from '@sundae/app-songs/definition';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { appCatalog } from '@/libs/Apps';

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t(songsApp.nameTransKey), description: t(songsApp.descriptionTransKey) };
}

export default function SongsLayout(props: { children: React.ReactNode }): React.ReactNode {
  if (!appCatalog.offers(songsApp.id)) {
    notFound();
  }
  return props.children;
}
