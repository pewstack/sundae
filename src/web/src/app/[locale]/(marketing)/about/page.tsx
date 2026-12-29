import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('About');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default async function AboutPage() {
  const t = await getTranslations('About');

  return (
    <>
      <h1 className="mb-2 text-heading-1 text-heading">{t('meta_title')}</h1>
      <p>{t('about_paragraph')}</p>
    </>
  );
}
