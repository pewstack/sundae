import { Button } from '@sundae/design-system/components/button';
import { Card, CardTitle } from '@sundae/design-system/components/card';
import { WorkspaceColumns } from '@sundae/design-system/components/workspace';
import { cn } from '@sundae/design-system/lib/utils';
import preview from '@sundae/storybook/preview';
import { CalendarIcon, MusicIcon, UsersIcon, SettingsIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { expect } from 'storybook/test';
import { NotesField, VenueField } from './Controls';
import { EditService } from './Overlays';
import { AppPalette, contrastRatio, Palette } from './Palette';
import { workspacePalettes } from './WorkspaceApps';

const sizes = [
  ['type_title', ['text-display-xl', 'text-display-lg', 'text-heading-1']],
  ['type_section', ['text-heading-2', 'text-heading-3', 'text-heading-4']],
  ['type_content', ['text-body-lg', 'text-body-md', 'text-body-sm', 'text-mono-md']],
  ['type_metadata', ['text-label', 'text-caption', 'text-caption-bold', 'text-micro-uppercase']],
  ['type_action', ['text-button-lg', 'text-button-md', 'text-button-sm']],
  [
    'type_chart',
    [
      'text-chart-section',
      'text-chart-chord',
      'text-chart-lyric',
      'text-stage-chord',
      'text-stage-lyric',
    ],
  ],
] as const;

function TypeScale() {
  const t = useTranslations('Stories');
  return (
    <Card>
      <CardTitle>{t('type')}</CardTitle>
      {sizes.map(([group, tokens]) => (
        <div key={group} className="grid gap-3 border-t border-border pt-4">
          <h3 className="text-heading-3">{t(group)}</h3>
          {tokens.map((token) => (
            <div className="grid items-baseline gap-1 sm:grid-cols-[1fr_2fr]" key={token}>
              <code className="text-caption wrap-anywhere text-muted-foreground">{token}</code>
              <span
                className={cn(
                  'wrap-anywhere',
                  token,
                  token.endsWith('chord') && 'text-primary',
                  token === 'text-mono-md' && 'font-mono',
                  token === 'text-micro-uppercase' && 'uppercase',
                )}
              >
                {token.endsWith('chord') ? 'G  D/F♯  Em' : t('service')}
              </span>
            </div>
          ))}
        </div>
      ))}
    </Card>
  );
}

function SpacingScale() {
  const t = useTranslations('Stories');
  return (
    <Card>
      <CardTitle>{t('spacing')}</CardTitle>
      <ul className="grid gap-2">
        {['w-1', 'w-2', 'w-3', 'w-4', 'w-6', 'w-8', 'w-10', 'w-12', 'w-16'].map((width) => (
          <li key={width} className="flex items-center gap-3">
            <code className="w-12 shrink-0 text-caption">{width}</code>
            <span className={`h-3 rounded-xs bg-primary ${width}`} />
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 text-label">
        <CalendarIcon className="size-4" aria-hidden="true" />
        {t('compact')} <code>gap-2</code>
      </div>
      <div className="grid max-w-md gap-3">
        <h3 className="text-label">
          {t('input_gap')} <code>gap-3</code>
        </h3>
        <VenueField />
        <NotesField />
      </div>
    </Card>
  );
}

function ResponsiveLayout() {
  const t = useTranslations('Stories');
  return (
    <Card>
      <CardTitle>{t('layout')}</CardTitle>
      <p className="text-body-sm text-muted-foreground">
        {t('sections')} <code>WorkspaceColumns</code>
      </p>
      <div className="@container rounded-xl bg-workspace p-2 text-label">
        <div className="rounded-lg bg-sheet px-4 pb-4">
          <WorkspaceColumns>
            <div className="border-t border-border py-3">{t('order')}</div>
            <div className="border-t border-border py-3">{t('team')}</div>
          </WorkspaceColumns>
          <div className="mt-4 rounded-lg bg-player px-4 py-2">{t('morning')}</div>
        </div>
      </div>
    </Card>
  );
}

function ElevationScale() {
  const t = useTranslations('Stories');
  const levels = [
    ['raised', 'shadow-raised'],
    ['floating', 'shadow-floating'],
    ['overlay', 'shadow-overlay'],
  ] as const;
  return (
    <Card>
      <CardTitle>{t('elevation')}</CardTitle>
      <div className="flex flex-wrap gap-3">
        {['rounded-xs', 'rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-full'].map(
          (radius) => (
            <code key={radius} className={`border border-input bg-card p-3 text-caption ${radius}`}>
              {radius}
            </code>
          ),
        )}
      </div>
      <div className="grid gap-6 py-4 sm:grid-cols-3">
        {levels.map(([label, shadow]) => (
          <div
            key={label}
            className={`grid gap-2 rounded-md border border-border bg-popover p-5 text-label text-popover-foreground ${shadow}`}
          >
            {t(label)}
            <code className="text-caption wrap-anywhere">{shadow}</code>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Icons() {
  const t = useTranslations('Stories');
  return (
    <Card>
      <CardTitle>{t('icons')}</CardTitle>
      <div className="flex flex-wrap items-center gap-6">
        <Button>
          <CalendarIcon aria-hidden="true" />
          {t('public')}
        </Button>
        <span className="flex items-center gap-2 text-label">
          <UsersIcon aria-hidden="true" className="size-5 text-primary" />
          {t('team')}
        </span>
        <span className="flex items-center gap-2 text-label">
          <MusicIcon aria-hidden="true" className="size-5 text-primary" />
          {t('songs')}
        </span>
        <Button variant="outline" aria-label={t('settings')} size="icon">
          <SettingsIcon aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
}

const meta = preview.meta({
  title: 'Foundations/First Light',
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          'Choose a role before a hue. These ratios use the rendered text and background on the current surface. Keep body text at 4.5:1 or above and all Stage text at 7:1 or above. Hairlines divide rows. Use the stronger input border for controls and the ring for focus.',
      },
    },
  },
});

export const Colors = meta.story({
  render: () => <Palette />,
  async play({ canvasElement, globals }) {
    const pairs = canvasElement.querySelectorAll<HTMLElement>('[data-contrast]');
    await expect(pairs).toHaveLength(14);
    await Promise.all(
      [...pairs].map(async (pair) => {
        await expect(Number(pair.dataset.contrast), pair.textContent ?? '').toBeGreaterThanOrEqual(
          globals.theme === 'stage' ? 7 : 4.5,
        );
      }),
    );
  },
});

export const StageColors = Colors.extend({
  globals: { theme: 'stage' },
  render: () => <Palette />,
});

/** Compare the planned palettes in roadmap order. See the [organization workspace](?path=/story/templates-organization-settings--apps) for a static example. */
export const AppPalettes = meta.story({
  render: () => <AppPalette />,
  async play({ canvasElement }) {
    const swatches = canvasElement.querySelectorAll('[data-app-accent]');
    const colors = [...swatches].map((swatch) => getComputedStyle(swatch).backgroundColor);
    await expect(colors).toHaveLength(workspacePalettes.length);
    await expect(colors).not.toContain('rgba(0, 0, 0, 0)');
    await expect(new Set(colors).size).toBe(workspacePalettes.length);

    async function expectContrast(selector: string, minimum: number) {
      const ratios = [...canvasElement.querySelectorAll(selector)].map(contrastRatio);
      await expect(ratios).toHaveLength(workspacePalettes.length);
      await expect(Math.min(...ratios)).toBeGreaterThanOrEqual(minimum);
    }

    await expectContrast('[data-app-day]', 4.5);
    await expectContrast('[data-app-stage]', 7);
  },
});

/** Outfit carries every level. Pick the semantic heading level independently of its visual size. */
export const Typography = meta.story({ render: TypeScale });
export const Spacing = meta.story({ render: SpacingScale });
export const Layout = meta.story({ render: ResponsiveLayout });

/** Use small corners on inputs, medium corners on messages and larger corners on dialogs. Keep page sections flat. */
export const RadiusAndElevation = meta.story({ render: ElevationScale });

/** Use 16px icons in buttons and 20px icons beside section labels. Hide decorative icons and label icon-only controls. */
export const Iconography = meta.story({ render: Icons });

/** Open the edit dialog to compare the 150 ms button response with the 200 ms dialog transition. Stage mode and reduced motion turn both off. */
export const Motion = meta.story({ render: () => <EditService /> });
