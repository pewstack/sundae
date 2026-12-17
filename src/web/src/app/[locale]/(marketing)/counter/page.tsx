import { counterApp } from '@sundae/app-counter/definition';
import { createCounterMetadata, CounterPage } from '@sundae/app-counter/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;

  return await createCounterMetadata({ locale });
}

export default function Counter() {
  if (!appCatalog.offers(counterApp.id)) {
    notFound();
  }

  return <CounterPage runtime={appRuntime} />;
}
