/// <reference types="vite/client" />

import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import { DocsPage, useOf } from '@storybook/addon-docs/blocks';
import addonVitest from '@storybook/addon-vitest';
import { definePreview } from '@storybook/react-vite';
import { Surface } from '@sundae/design-system/components/surface';
import { NextIntlClientProvider } from 'next-intl';
import { FictionalNotice } from '../src/design-system/stories/FictionalNotice';
import { storyMessages } from '../src/design-system/stories/messages';
import { firstLight } from './theme';
import './preview.css';

function HandbookPage() {
  const { preparedMeta } = useOf('meta', ['meta']);
  return (
    <>
      {preparedMeta.tags.includes('fictional') && (
        <NextIntlClientProvider locale="en" messages={storyMessages('en')} timeZone="UTC">
          <div className="sb-unstyled">
            <FictionalNotice />
          </div>
        </NextIntlClientProvider>
      )}
      <DocsPage />
    </>
  );
}

export default definePreview({
  addons: [addonDocs(), addonA11y(), addonVitest()],
  tags: ['autodocs'],
  globalTypes: {
    theme: {
      toolbar: {
        icon: 'paintbrush',
        dynamicTitle: true,
        items: [
          { value: 'day', title: 'First Light' },
          { value: 'stage', title: 'Stage' },
        ],
      },
    },
    locale: {
      toolbar: {
        icon: 'globe',
        dynamicTitle: true,
        items: [
          { value: 'en', title: 'English' },
          { value: 'fr', title: 'Français' },
        ],
      },
    },
  },
  initialGlobals: { theme: 'day', locale: 'en' },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { disable: true },
    docs: {
      codePanel: true,
      page: HandbookPage,
      theme: { ...firstLight, fontBase: 'Outfit, system-ui, sans-serif' },
    },
    a11y: { test: 'error' },
    viewport: {
      options: {
        mobile: { name: 'Mobile', styles: { width: '320px', height: '720px' }, type: 'mobile' },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' }, type: 'tablet' },
        laptop: { name: 'Laptop', styles: { width: '1280px', height: '720px' }, type: 'desktop' },
        desktop: { name: 'Desktop', styles: { width: '1280px', height: '900px' }, type: 'desktop' },
      },
    },
  },
  decorators: [
    (Story, context) => {
      const locale = context.globals.locale === 'fr' ? 'fr' : 'en';
      const stage = context.globals.theme === 'stage';
      const workspace = context.tags.includes('workspace');
      const screenshot = context.tags.includes('screenshot');
      const padding = context.viewMode === 'docs' ? 'p-5' : 'min-h-dvh p-4 sm:p-8';

      return (
        <NextIntlClientProvider
          key={locale}
          locale={locale}
          messages={storyMessages(locale)}
          timeZone="UTC"
        >
          <Surface
            lang={locale}
            data-testid={screenshot || context.tags.includes('visual') ? 'visual' : undefined}
            data-screenshot={screenshot || undefined}
            data-theme={stage ? 'stage' : undefined}
            className={workspace ? undefined : padding}
          >
            {workspace ? (
              <Story />
            ) : (
              <div className="mx-auto max-w-[1000px]">
                {context.viewMode === 'story' && context.tags.includes('fictional') && (
                  <FictionalNotice />
                )}
                <Story />
              </div>
            )}
          </Surface>
        </NextIntlClientProvider>
      );
    },
  ],
});
