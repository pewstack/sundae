'use client';

import type { Messages } from '@sundae/app-planner/locales';
import { NextIntlClientProvider, useLocale, useMessages } from 'next-intl';

export function PlannerMessageProvider(props: {
  messages?: Messages['Planner'];
  children: React.ReactNode;
}) {
  // Nested providers replace messages. Merge here so the server only sends Planner.
  const parent = useMessages();
  const messages = props.messages ? { ...parent, Planner: props.messages } : parent;
  return (
    <NextIntlClientProvider locale={useLocale()} messages={messages}>
      {props.children}
    </NextIntlClientProvider>
  );
}
