import { Card, CardTitle } from '@sundae/ui-web/components/card';
import { useSurfaceTheme } from '@sundae/ui-web/components/surface';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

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
  const values = color.match(/[\d.]+/gu)?.map((value) => {
    const channel = Number(value) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [red, green, blue] = values ?? [];
  if (!color.startsWith('rgb(') || red === undefined || green === undefined || blue === undefined) {
    throw new Error(`Expected an opaque sRGB color, received ${color}`);
  }
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function ColorPair(props: { classes: string; label: string }) {
  const t = useTranslations('Stories');
  const [contrast, setContrast] = useState<number>();

  function measure(element: HTMLSpanElement | null) {
    if (element) {
      const styles = getComputedStyle(element);
      const text = luminance(styles.color);
      const background = luminance(styles.backgroundColor);
      setContrast((Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05));
    }
  }

  return (
    <li className="grid gap-2">
      <span
        ref={measure}
        className={`grid min-h-20 content-center gap-1 rounded-md border border-border px-4 py-2 ${props.classes}`}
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
  const theme = useSurfaceTheme();
  return (
    <Card>
      <CardTitle>{t('colors')}</CardTitle>
      <ul key={theme} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {samples.map(([label, classes]) => (
          <ColorPair key={label} classes={classes} label={t(label)} />
        ))}
      </ul>
      <div className="flex flex-wrap gap-6 py-3 text-body-sm">
        <span className="rounded-sm px-2 py-1 outline-2 outline-offset-2 outline-ring">
          {t('color_focus')} <code>ring</code>
        </span>
        <span className="border-b border-border py-1">
          {t('color_line')} <code>border</code>
        </span>
      </div>
    </Card>
  );
}
