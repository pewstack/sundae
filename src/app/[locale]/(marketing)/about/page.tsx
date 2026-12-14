import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('About');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default async function About() {
  const t = await getTranslations('About');

  return <p>{t('about_paragraph')}</p>;
}
