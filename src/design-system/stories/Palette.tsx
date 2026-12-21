import { AppIcon } from '@sundae/design-system/components/app-icon';
import { Card, CardDescription, CardTitle } from '@sundae/design-system/components/card';
import { useSurfaceAttributes } from '@sundae/design-system/components/surface';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { workspacePalettes } from './WorkspaceApps';

// Each sample pairs opaque sRGB text and background utilities from the actual theme.
const samples = [
  ['color_body', 'bg-background text-foreground'],
  ['color_heading', 'bg-background text-heading'],
  ['color_primary', 'bg-primary text-primary-foreground'],
  ['color_secondary', 'bg-secondary text-secondary-foreground'],
  ['color_accent', 'bg-accent text-accent-foreground'],
  ['color_hint', 'bg-muted text-muted-foreground'],
  ['color_dialog', 'bg-popover text-popover-foreground'],
  ['color_field', 'bg-field text-card-foreground'],
  ['color_chord', 'bg-card text-primary'],
  ['color_error', 'bg-destructive text-destructive-foreground'],
  ['color_success', 'bg-success-soft text-success'],
  ['color_warning', 'bg-warning-soft text-warning'],
  ['color_info', 'bg-info-soft text-info'],
  ['color_invalid', 'bg-danger-soft text-destructive'],
] as const;

function luminance(color: string) {
  // color-mix() serializes as color(srgb …) with channels in the range 0–1.
  const srgb = color.startsWith('color(srgb ');
  const values = color.match(/[\d.]+/gu)?.map((value) => {
    const channel = srgb ? Number(value) : Number(value) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [red, green, blue] = values ?? [];
  if (
    (!srgb && !color.startsWith('rgb(')) ||
    red === undefined ||
    green === undefined ||
    blue === undefined
  ) {
    throw new Error(`Expected an opaque sRGB color, received ${color}`);
  }
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(element: Element) {
  const styles = getComputedStyle(element);
  const text = luminance(styles.color);
  const background = luminance(styles.backgroundColor);
  return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);
}

function ColorPair(props: { classes: string; label: string }) {
  const t = useTranslations('Stories');
  const [contrast, setContrast] = useState<number>();

  function measure(element: HTMLSpanElement | null) {
    if (element) {
      setContrast(contrastRatio(element));
    }
  }

  return (
    <li className="grid content-start gap-1">
      <span
        ref={measure}
        className={`flex flex-wrap items-baseline justify-between gap-x-2 rounded-md border border-border px-3 py-2 ${props.classes}`}
      >
        <strong className="text-label">{props.label}</strong>
        <span data-contrast={contrast} data-numeric className="text-caption">
          {t('color_ratio')} {contrast?.toFixed(2)}:1
        </span>
      </span>
      <code className="text-caption wrap-anywhere">{props.classes}</code>
    </li>
  );
}

export function Palette() {
  const t = useTranslations('Stories');
  const surface = useSurfaceAttributes();
  const theme = surface['data-theme'] ?? 'day';
  const palette = surface['data-palette'] ?? 'default';
  return (
    <Card>
      <CardTitle>{t('colors')}</CardTitle>
      <CardDescription>{t('color_description')}</CardDescription>
      <ul key={`${theme}-${palette}`} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {samples.map(([label, classes]) => (
          <ColorPair key={label} classes={classes} label={t(label)} />
        ))}
      </ul>
      <div className="flex flex-wrap gap-6 py-3 text-body-sm">
        <span className="rounded-sm px-2 py-1 outline-2 outline-offset-2 outline-ring">
          {t('color_focus')} <code>ring</code>
        </span>
        <span className="rounded-sm border border-input px-2 py-1">
          {t('color_input')} <code>border-input</code>
        </span>
        <span className="border-b border-border py-1">
          {t('color_line')} <code>border</code>
        </span>
      </div>
    </Card>
  );
}

export function AppPalette() {
  const t = useTranslations();
  return (
    <Card>
      <CardTitle>{t('Stories.app_palettes')}</CardTitle>
      <CardDescription>
        {t.rich('Stories.app_palette_description', { code: (text) => <code>{text}</code> })}
      </CardDescription>
      <ul className="max-w-2xl divide-y divide-border">
        {workspacePalettes.map((app) => (
          <li
            key={app.id}
            data-palette={app.appearance.accent}
            className="grid grid-cols-2 items-center gap-2 py-2 sm:grid-cols-[2fr_1fr_1fr]"
          >
            <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
              <span
                data-app-accent={app.id}
                className="size-9 shrink-0 rounded-md bg-(--palette-base)"
              />
              <div>
                <h3 className="text-label">{t(app.nameTransKey)}</h3>
                <code className="text-caption text-muted-foreground">
                  {`data-palette="${app.appearance.accent}"`}
                </code>
              </div>
            </div>
            <div
              data-app-day={app.id}
              className="flex h-9 items-center justify-center gap-2 rounded-md bg-(--palette-soft) text-label text-(color:--palette-base) [&_svg]:size-4"
            >
              <AppIcon name={app.appearance.icon} />
              {t('Stories.app_day')}
            </div>
            <div
              data-app-stage={app.id}
              className="flex h-9 items-center justify-center gap-2 rounded-md bg-stage text-label text-(color:--palette-light) [&_svg]:size-4"
            >
              <AppIcon name={app.appearance.icon} />
              {t('Stories.app_stage')}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
