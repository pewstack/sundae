import { counterApp } from '@sundae/app-counter/definition';
import { readCounter } from '@sundae/app-counter/queries';
import { createCounterMetadata } from '@sundae/app-counter/ui';
import { CounterPage } from '@sundae/app-counter/ui/web';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { appCatalog } from '@/libs/Apps';
import { incrementCounterAction } from '@/libs/CounterActions';
import { db } from '@/libs/DB';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'Counter' });

  return createCounterMetadata({ t });
}

export default async function Counter() {
  if (!appCatalog.offers(counterApp.id)) {
    notFound();
  }

  // `x-e2e-random-id` is used for end-to-end testing to make isolated requests
  // The default value is 0 when there is no `x-e2e-random-id` header
  const headersList = await headers();
  const id = Number(headersList.get('x-e2e-random-id')) || 0;
  const count = await readCounter({ db, id });

  return <CounterPage count={count} actions={{ increment: incrementCounterAction }} />;
}
