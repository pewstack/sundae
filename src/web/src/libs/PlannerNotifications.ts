import type { DeviceSubscription, InboxEntry } from '@sundae/app-planner/contracts';
import { noticeText } from '@sundae/app-planner/locales';
import { hasLocale } from 'next-intl';
import webPush from 'web-push';
import { workspaceRoot } from '@/libs/DashboardPaths';
import { Env } from '@/libs/Env';
import { routing } from '@/libs/I18nRouting';
import { getBaseUrl, getI18nPath } from '@/utils/Helpers';

export async function renderNotice(input: {
  entry: InboxEntry;
  locale: string;
  organizationSlug: string;
  churchSlug: string;
}) {
  const { entry, organizationSlug, churchSlug } = input;
  const locale = hasLocale(routing.locales, input.locale) ? input.locale : routing.defaultLocale;
  const root = workspaceRoot(encodeURIComponent(organizationSlug), encodeURIComponent(churchSlug));
  const link = new URL(getI18nPath(`${root}/planner/my-schedule`, locale), getBaseUrl()).href;
  const { subject, text, title } = await noticeText({ entry, locale, link });
  return { title, link, email: { from: Env.EMAIL_FROM, subject, text } };
}

export async function sendPush(input: {
  device: DeviceSubscription;
  title: string;
  link: string;
  id: string;
}) {
  const {
    PLANNER_PUSH_PUBLIC_KEY: publicKey,
    PLANNER_PUSH_PRIVATE_KEY: privateKey,
    PLANNER_PUSH_CONTACT: contact,
  } = Env;
  if (!publicKey || !privateKey || !contact || Env.NODE_ENV === 'test') {
    return 'unconfigured' as const;
  }
  const { device, title, link, id } = input;
  try {
    await webPush.sendNotification(device, JSON.stringify({ title, link, id }), {
      vapidDetails: { subject: `mailto:${contact}`, publicKey, privateKey },
      TTL: 3600,
      timeout: 5000,
      topic: id.replaceAll('-', ''),
    });
    return 'sent' as const;
  } catch (error) {
    if (
      error instanceof webPush.WebPushError &&
      (error.statusCode === 404 || error.statusCode === 410)
    ) {
      return 'gone' as const;
    }
    return 'failed' as const;
  }
}
