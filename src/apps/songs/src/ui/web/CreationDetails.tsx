import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import { Textarea } from '@sundae/design-system/components/textarea';
import { ChevronDownIcon, PlusIcon, XIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { chartMetadata } from '../../ChartFile';
import { setTags } from '../../Composition';
import type { Edit } from '../../Editing';
import {
  maxCcliLength,
  maxCreditsLength,
  maxDetailLength,
  maxMeterLength,
  maxTempo,
  minTempo,
} from '../../Limits';
import { KeySelect } from './Chart';

type DetailsProps = { edit: Edit; onChange: (patch: Partial<Edit>) => void };

function Suggestions(props: {
  label: string;
  value: string;
  choices: string[];
  autoFocus?: boolean;
  limit?: number;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  const list = useId();
  return (
    <div className="relative min-w-0">
      <Input
        aria-label={props.label}
        autoFocus={props.autoFocus}
        list={list}
        value={props.value}
        required={props.required}
        maxLength={props.limit ?? maxDetailLength}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        className="pe-8 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:end-2 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
      />
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute end-2.5 top-1/2 size-4 -translate-y-1/2 text-heading"
      />
      <datalist id={list}>
        {props.choices.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </datalist>
    </div>
  );
}

function Tags(props: DetailsProps) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const [tag, setTag] = useState('');
  const { tags } = chartMetadata(props.edit.chart);
  const value = tag.trim();
  const valid = value && !/[{},]/u.test(value) && !tags.includes(value);
  function add() {
    if (!valid) {
      return;
    }
    props.onChange({ chart: setTags(props.edit.chart, [...tags, value]) });
    setTag('');
    setOpen(false);
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {tags.map((name) => (
        <Badge key={name} className="max-w-full gap-1">
          <span className="truncate">{name}</span>
          <button
            type="button"
            className="cursor-pointer"
            aria-label={t('remove_tag', { name })}
            onClick={() => {
              props.onChange({
                chart: setTags(
                  props.edit.chart,
                  tags.filter((item) => item !== name),
                ),
              });
            }}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </Badge>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline">
            <PlusIcon aria-hidden="true" />
            {t('add_tag')}
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label={t('add_tag')} data-private="">
          <Input
            aria-label={t('tag')}
            placeholder={t('tag')}
            value={tag}
            maxLength={maxDetailLength}
            onChange={(event) => {
              setTag(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button disabled={!valid} onClick={add}>
            {t('add_tag')}
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function CreationDetails(props: DetailsProps & { editDetails?: boolean }) {
  const t = useTranslations('Songs');
  const { edit, onChange } = props;
  const languages = new Intl.DisplayNames(useLocale(), { type: 'language' });
  return (
    <aside
      aria-label={t('details')}
      className="min-w-0 divide-y divide-border border-border bg-player/70 px-4 pb-4 text-body-sm @max-5xl/workspace:mb-5 @max-5xl/workspace:rounded-md @5xl/workspace:overflow-y-auto @5xl/workspace:border-s @6xl/workspace:px-5 [&_input]:border-border [&_input]:bg-sheet [&_label]:text-body-sm [&_select]:border-border [&_select]:bg-sheet"
    >
      <section className="grid gap-3 py-4">
        <h2 className="text-heading-3 text-heading">{t('details')}</h2>
        <Field label={t('writer')}>
          <Input
            autoFocus={props.editDetails}
            placeholder={t('add_writer')}
            value={edit.writer}
            maxLength={maxDetailLength}
            onChange={(event) => {
              onChange({ writer: event.target.value });
            }}
          />
        </Field>
        <Field label={t('artist')}>
          <Input
            placeholder={t('add_artist')}
            value={edit.artist}
            maxLength={maxDetailLength}
            onChange={(event) => {
              onChange({ artist: event.target.value });
            }}
          />
        </Field>
        <Label className="grid gap-1">
          {t('language')}
          <Suggestions
            label={t('language')}
            value={edit.language}
            choices={['en', 'fr', 'sv', 'ru', 'es', 'de', 'pt'].map(
              (code) => languages.of(code) ?? code,
            )}
            onChange={(language) => {
              onChange({ language });
            }}
          />
        </Label>
      </section>
      <section className="grid gap-3 py-4">
        <h2 className="text-heading-3 text-heading">{t('arrangement')}</h2>
        <Suggestions
          label={t('arrangement')}
          autoFocus={!edit.arrangement}
          value={edit.arrangement}
          choices={[t('acoustic'), t('full_band'), t('piano'), t('choir')]}
          required
          onChange={(arrangement) => {
            onChange({ arrangement });
          }}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] items-end gap-2 [&_input[list]]:ps-2 [&_input[list]]:pe-5 [&_select]:ps-2 [&_select]:pe-5 [&_svg]:end-1.5 [&_svg]:size-3.5">
          <Label className="grid min-w-0 gap-1">
            {t('key')}
            <KeySelect
              label={t('original_key')}
              value={edit.key}
              allModes
              onChange={(key) => {
                onChange({ key });
              }}
            />
          </Label>
          <Label className="grid min-w-0 gap-1">
            {t('tempo_label')}
            <span className="relative min-w-0">
              <Input
                type="number"
                className="peer [appearance:textfield] pe-1 [&::-webkit-inner-spin-button]:appearance-none"
                aria-label={t('tempo')}
                required
                min={minTempo}
                max={maxTempo}
                value={edit.tempo}
                onChange={(event) => {
                  onChange({ tempo: event.target.value });
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-1 inset-y-px flex items-center bg-sheet ps-1.5 font-normal peer-focus:hidden"
              >
                {t('bpm', { tempo: edit.tempo })}
              </span>
            </span>
          </Label>
          <Label className="grid min-w-0 gap-1">
            {t('meter')}
            <Suggestions
              label={t('meter')}
              limit={maxMeterLength}
              value={edit.meter}
              choices={['4/4', '3/4', '6/8', '2/4', '12/8', '5/4', '7/8']}
              onChange={(meter) => {
                onChange({ meter });
              }}
            />
          </Label>
        </div>
      </section>
      <div className="grid gap-3 pt-4">
        <Tags {...props} />
        <details open={props.editDetails}>
          <summary className="cursor-pointer text-label text-subtle-foreground">
            {t('credits')}
          </summary>
          <div className="grid gap-3 pt-3">
            <Field label={t('ccli')}>
              <Input
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={maxCcliLength}
                value={edit.ccli ?? ''}
                onChange={(event) => {
                  onChange({ ccli: event.target.value });
                }}
              />
            </Field>
            <Field label={t('source')}>
              <Input
                value={edit.source}
                maxLength={maxDetailLength}
                onChange={(event) => {
                  onChange({ source: event.target.value });
                }}
              />
            </Field>
            <Field label={t('credits')}>
              <Textarea
                rows={2}
                maxLength={maxCreditsLength}
                value={edit.credits}
                onChange={(event) => {
                  onChange({ credits: event.target.value });
                }}
              />
            </Field>
          </div>
        </details>
      </div>
    </aside>
  );
}
