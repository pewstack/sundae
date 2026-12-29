import type { Metadata, Viewport } from 'next';
import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import { RootMessages } from '@/components/ClientMessages';
import { ShellAuth } from '@/components/ShellAuth';
import { ShellNavigation } from '@/components/ShellNavigation';
import { publicAppRoutes } from '@/libs/Apps';
import { fontVariables } from '@/libs/Fonts';
import { routing } from '@/libs/I18nRouting';
import '@/styles/global.css';

export const metadata: Metadata = {
  icons: [
    {
      rel: 'apple-touch-icon',
      url: '/apple-touch-icon.png',
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '32x32',
      url: '/favicon-32x32.png',
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '16x16',
      url: '/favicon-16x16.png',
    },
    {
      rel: 'icon',
      url: '/favicon.ico',
    },
    {
      rel: 'icon',
      type: 'image/svg+xml',
      sizes: 'any',
      url: '/brand/sundae-mark.svg',
    },
  ],
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function RootLayout(props: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  return (
    <html lang={locale} className={fontVariables}>
      <body>
        <RootMessages locale={locale}>
          <ShellNavigation publicRoutes={publicAppRoutes}>
            <ShellAuth>{props.children}</ShellAuth>
          </ShellNavigation>
        </RootMessages>
      </body>
    </html>
  );
}
