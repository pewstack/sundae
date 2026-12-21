import { Button } from '@sundae/design-system/components/button';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Switch } from '@sundae/design-system/components/switch';
import { cn } from '@sundae/design-system/lib/utils';
import { CaseSensitiveIcon, MinusIcon, PlusIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { Key } from '../../Chart';
import { shapesFor } from '../../Chart';
import type { PreferenceEdit, Preferences } from '../../contracts';
import { KeySelect } from './Chart';

type KeyPreview =
  | { performanceKey: Key; onKey: (key: Key) => void }
  | { performanceKey?: never; onKey?: never };

export function PersonalControls(
  props: KeyPreview & {
    id: string;
    compact?: boolean;
    preferences: Preferences;
    children?: React.ReactNode;
    onPreferences: (edit: PreferenceEdit) => void;
  },
) {
  const t = useTranslations('Songs');
  const { preferences, compact } = props;
  const select = compact
    ? 'gap-1 rounded-sm border border-border bg-card ps-2.5 text-label text-foreground focus-within:ring-1 focus-within:ring-ring [&_select]:min-h-7.5 [&_select]:border-0 [&_select]:bg-transparent [&_select]:ps-0.5 [&_select]:pe-6 [&_select]:font-semibold [&_select]:[field-sizing:content] [&_select]:pointer-coarse:min-h-10.5 [&_svg]:end-1.5 [&_svg]:size-3.5'
    : undefined;
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-5 gap-y-3 print:hidden',
        compact && 'gap-x-2.5 gap-y-2',
      )}
    >
      {props.onKey && (
        <Label className={select}>
          {t('key')}
          <KeySelect label={t('key')} value={props.performanceKey} onChange={props.onKey} />
        </Label>
      )}
      <Label className={select}>
        {t('capo')}
        <NativeSelect
          aria-label={t('capo')}
          value={preferences.capos[props.id] ?? 0}
          onChange={(event) => {
            props.onPreferences({
              setting: 'capo',
              id: props.id,
              value: Number(event.target.value),
            });
          }}
        >
          {Array.from({ length: 12 }, (_, fret) => (
            <NativeSelectOption key={fret} value={fret}>
              {fret}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Label>
      <Label
        className={cn(
          compact &&
            'gap-2 text-label text-foreground @xl:px-1 @xl:before:me-1 @xl:before:h-4 @xl:before:border-s @xl:before:border-border @xl:after:ms-1 @xl:after:h-4 @xl:after:border-s @xl:after:border-border',
        )}
      >
        <Switch
          aria-label={t('show_chords')}
          className={
            compact
              ? 'h-4 w-7 [&>span]:size-3 [&>span]:data-[state=checked]:translate-x-3'
              : undefined
          }
          checked={preferences.chords}
          onCheckedChange={(chords) => {
            props.onPreferences({ setting: 'chords', value: chords });
          }}
        />
        {t(compact ? 'chords' : 'show_chords')}
      </Label>
      {compact ? (
        <div className="flex items-center text-foreground">
          <Button
            variant="ghost"
            size="icon"
            className="w-6 disabled:bg-transparent"
            aria-label={t('standard_text')}
            title={t('standard_text')}
            disabled={!preferences.large}
            onClick={() => {
              props.onPreferences({ setting: 'large', value: false });
            }}
          >
            <MinusIcon aria-hidden="true" />
          </Button>
          <CaseSensitiveIcon
            aria-hidden="true"
            className={cn('size-5', preferences.large && 'size-6')}
          />
          <Button
            variant="ghost"
            size="icon"
            className="w-6 disabled:bg-transparent"
            aria-label={t('large')}
            title={t('large')}
            disabled={preferences.large}
            onClick={() => {
              props.onPreferences({ setting: 'large', value: true });
            }}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <Label>
          <Switch
            checked={preferences.large}
            onCheckedChange={(large) => {
              props.onPreferences({ setting: 'large', value: large });
            }}
          />
          {t('large')}
        </Label>
      )}
      {props.children}
    </div>
  );
}

export function PerformancePart(props: { performanceKey: Key; capo: number }) {
  const t = useTranslations('Songs');
  const { performanceKey: key, capo } = props;
  return (
    <p className="text-label text-primary">
      {t('part', { shapes: shapesFor(key, capo), capo, key })}
    </p>
  );
}
