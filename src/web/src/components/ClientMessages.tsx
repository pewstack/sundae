import type { Locale } from 'next-intl';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { PlannerMessageProvider } from './PlannerMessageProvider';

export async function RootMessages(props: { locale: Locale; children: React.ReactNode }) {
  // Dashboard menus, app listings and role permissions resolve their labels on the server.
  const { Planner: _planner, ...messages } = await getMessages();
  return (
    <NextIntlClientProvider locale={props.locale} messages={messages}>
      {props.children}
    </NextIntlClientProvider>
  );
}

export async function PlannerMessages(props: { enabled?: boolean; children: React.ReactNode }) {
  // Keep the provider mounted so a change in Planner access preserves Songs edits.
  const messages = props.enabled === false ? undefined : await getMessages();
  return (
    <PlannerMessageProvider messages={messages?.Planner}>{props.children}</PlannerMessageProvider>
  );
}
