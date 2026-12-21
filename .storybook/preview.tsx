/// <reference types="vite/client" />

import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import {
  Controls,
  Description,
  Primary,
  Stories,
  Subtitle,
  Title,
  useOf,
} from '@storybook/addon-docs/blocks';
import addonVitest from '@storybook/addon-vitest';
import { definePreview } from '@storybook/react-vite';
import { Surface } from '@sundae/design-system/components/surface';
import { NextIntlClientProvider } from 'next-intl';
import { workspacePalettes } from '../src/design-system/stories/AppPalettes';
import { storyMessages } from '../src/design-system/stories/messages';
import { firstLight } from './theme';
import './preview.css';

function HandbookPage() {
  const { story } = useOf('story', ['story']);
  return (
    <>
      <Title />
      <Subtitle />
      <Description of="meta" />
      <Description of="story" />
      <Primary />
      {!story.parameters.controls?.disable && (
        <div className="max-w-full overflow-x-auto">
          <Controls include={story.parameters.controls?.include} />
        </div>
      )}
      <Stories includePrimary={false} />
    </>
  );
}

export default definePreview({
  addons: [addonDocs(), addonA11y(), addonVitest()],
  tags: ['autodocs'],
  globalTypes: {
    theme: {
      toolbar: {
        icon: 'contrast',
        dynamicTitle: true,
        items: [
          { value: 'day', title: 'First Light' },
          { value: 'stage', title: 'Stage' },
        ],
      },
    },
    palette: {
      description: 'App palette',
      toolbar: {
        icon: 'paintbrush',
        dynamicTitle: true,
        items: [
          { value: 'default', title: 'Default' },
          ...workspacePalettes.map((app) => ({
            value: app.accent,
            title: storyMessages().Stories[app.name],
          })),
        ],
      },
    },
  },
  initialGlobals: { theme: 'day', palette: 'default' },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { disable: true },
    docs: {
      canvas: { sourceState: 'none' },
      codePanel: false,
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
      const stage = context.globals.theme === 'stage';
      const palette = context.globals.palette;
      const screenshot = context.tags.includes('screenshot');
      const padding = context.viewMode === 'docs' ? 'p-5' : 'min-h-dvh p-4 sm:p-8';

      return (
        <NextIntlClientProvider locale="en" messages={storyMessages()} timeZone="UTC">
          <Surface
            lang="en"
            data-testid={screenshot || context.tags.includes('visual') ? 'visual' : undefined}
            data-screenshot={screenshot || undefined}
            data-palette={palette === 'default' ? undefined : palette}
            data-theme={stage ? 'stage' : undefined}
            className={padding}
          >
            <div className="mx-auto max-w-[1000px]">
              <Story />
            </div>
          </Surface>
        </NextIntlClientProvider>
      );
    },
  ],
});
