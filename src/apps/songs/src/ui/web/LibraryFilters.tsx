import { Button } from '@sundae/design-system/components/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@sundae/design-system/components/command';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  GlobeIcon,
  MetronomeIcon,
  MicIcon,
  MusicIcon,
  PlusIcon,
  TagIcon,
  TimerIcon,
  XIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { keys, parseKey } from '../../Chart';
import type { LibraryCriteria, LibraryFilters } from '../../contracts';
import { maxDetailLength, maxMeterLength, maxTempo, minTempo } from '../../Limits';

const fields = [
  { id: 'key', icon: MusicIcon },
  { id: 'tempo', icon: MetronomeIcon },
  { id: 'meter', icon: TimerIcon },
  { id: 'tags', icon: TagIcon },
  { id: 'artist', icon: MicIcon },
  { id: 'language', icon: GlobeIcon },
] as const;

type FilterOption = (typeof fields)[number];
type Filter = FilterOption['id'];

function tempoRange(criteria: LibraryCriteria = {}) {
  const { minTempo: min, maxTempo: max } = criteria;
  if (min && max) {
    return min === max ? String(min) : `${min}–${max}`;
  }
  if (min) {
    return `≥ ${min}`;
  }
  return max ? `≤ ${max}` : undefined;
}

function changeCriteria(filters: LibraryFilters, patch: LibraryCriteria) {
  const criteria = { ...filters.criteria, ...patch };
  return { ...filters, criteria: Object.values(criteria).some(Boolean) ? criteria : undefined };
}

function withoutFilter(filters: LibraryFilters, field: Filter) {
  if (field === 'key') {
    return { ...filters, key: undefined };
  }
  return changeCriteria(
    filters,
    field === 'tempo' ? { minTempo: undefined, maxTempo: undefined } : { [field]: undefined },
  );
}

function FilterEditor(props: {
  field: Filter;
  filters: LibraryFilters;
  onApply: (next: LibraryFilters) => void;
}) {
  const t = useTranslations('Songs');
  const { field, filters } = props;
  const { criteria } = filters;
  const [invalid, setInvalid] = useState(false);
  if (field === 'key') {
    return (
      <Field label={t('original_key')}>
        <NativeSelect
          autoFocus
          defaultValue={filters.key ?? ''}
          onChange={(event) => {
            props.onApply({ ...filters, key: parseKey(event.target.value) });
          }}
        >
          <NativeSelectOption value="">{t('all_keys')}</NativeSelectOption>
          {keys.map((note) => (
            <NativeSelectOption key={note}>{note}</NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    );
  }
  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (field === 'tempo') {
      const min = Number(data.get('minTempo')) || undefined;
      const max = Number(data.get('maxTempo')) || undefined;
      if (min && max && min > max) {
        setInvalid(true);
        return;
      }
      props.onApply(changeCriteria(filters, { minTempo: min, maxTempo: max }));
      return;
    }
    const value = data.get(field);
    if (typeof value === 'string') {
      const text =
        field === 'tags'
          ? value
              .split(',')
              .map((tag) => tag.trim())
              .filter(Boolean)
              .join(',')
          : value.trim();
      props.onApply(changeCriteria(filters, { [field]: text || undefined }));
    }
  }
  return (
    <form className="grid gap-3" onSubmit={submit}>
      {field === 'tempo' ? (
        <div className="grid grid-cols-2 gap-2">
          {(['minTempo', 'maxTempo'] as const).map((bound) => (
            <Field key={bound} label={t(bound === 'minTempo' ? 'tempo_from' : 'tempo_to')}>
              <Input
                autoFocus={bound === 'minTempo'}
                type="number"
                name={bound}
                min={minTempo}
                max={maxTempo}
                defaultValue={criteria?.[bound]}
                onChange={() => {
                  setInvalid(false);
                }}
              />
            </Field>
          ))}
          {invalid && (
            <p role="alert" className="col-span-2 text-destructive">
              {t('invalid_tempo_range')}
            </p>
          )}
        </div>
      ) : (
        <Field label={t(field === 'tags' ? 'filter_tags' : field)}>
          <Input
            autoFocus
            name={field}
            defaultValue={criteria?.[field]}
            maxLength={field === 'meter' ? maxMeterLength : maxDetailLength}
          />
        </Field>
      )}
      <Button type="submit">{t('apply_filter')}</Button>
    </form>
  );
}

function FilterPicker(props: {
  filters: LibraryFilters;
  available: FilterOption[];
  onApply: (next: LibraryFilters) => void;
}) {
  const t = useTranslations('Songs');
  const [field, setField] = useState<Filter>();
  if (field) {
    return (
      <div className="grid gap-2 p-3">
        <Button
          size="sm"
          variant="ghost"
          className="-ms-2 justify-self-start"
          onClick={() => {
            setField(undefined);
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
          {t('back')}
        </Button>
        <FilterEditor field={field} filters={props.filters} onApply={props.onApply} />
      </div>
    );
  }
  return (
    <Command label={t('add_filter')}>
      <CommandInput autoFocus placeholder={t('find_filter')} />
      <CommandList>
        <CommandEmpty>{t('no_filters')}</CommandEmpty>
        {props.available.map(({ id, icon: Icon }) => (
          <CommandItem
            key={id}
            onSelect={() => {
              setField(id);
            }}
          >
            <Icon aria-hidden="true" />
            {t(id === 'tempo' ? 'tempo_label' : id)}
            <ChevronRightIcon aria-hidden="true" className="ms-auto" />
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );
}

function FilterChip(props: {
  label: string;
  field: Filter;
  filters: LibraryFilters;
  onChange: (next: LibraryFilters) => void;
}) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  return (
    <div className="flex max-w-full min-w-0 rounded-full bg-accent">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            className="min-w-0 rounded-s-full rounded-e-none pe-1 text-primary hover:underline"
            title={props.label}
          >
            <span className="truncate">{props.label}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label={props.label} data-private="">
          <FilterEditor
            field={props.field}
            filters={props.filters}
            onApply={(next) => {
              props.onChange(next);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <Button
        size="sm"
        variant="ghost"
        className="shrink-0 rounded-s-none rounded-e-full ps-1 pe-2 text-primary hover:bg-primary/10"
        aria-label={t('remove_filter', { filter: props.label })}
        onClick={() => {
          props.onChange(withoutFilter(props.filters, props.field));
        }}
      >
        <XIcon className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}

export function FilterBar(props: {
  filters: LibraryFilters;
  onChange: (next: LibraryFilters) => void;
  saveSearch: React.ReactNode;
}) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const { filters } = props;
  const tempo = tempoRange(filters.criteria);
  const values = {
    ...filters.criteria,
    key: filters.key,
    tempo: tempo && t('bpm', { tempo }),
  };
  const available = fields.filter(({ id }) => !values[id]);
  const active = available.length < fields.length;
  return (
    <div className="mt-2 grid min-w-0 gap-2">
      {active && (
        <div className="flex min-w-0 flex-wrap gap-1.5">
          {fields.map(({ id }) => {
            const value = values[id];
            if (!value) {
              return null;
            }
            return (
              <FilterChip
                key={id}
                field={id}
                filters={filters}
                label={t('filter_value', {
                  label: t(id === 'tempo' ? 'tempo_label' : id),
                  value,
                })}
                onChange={props.onChange}
              />
            );
          })}
        </div>
      )}
      <div className="flex min-w-0 items-center gap-1">
        {available.length > 0 && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button id="songs-filter" variant="outline" size="sm" className="gap-1 px-1.5">
                <PlusIcon aria-hidden="true" className="size-3.5" />
                {t('add_filter')}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-56 p-0" aria-label={t('add_filter')} data-private="">
              <FilterPicker
                filters={filters}
                available={available}
                onApply={(next) => {
                  props.onChange(next);
                  setOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
        )}
        {active && (
          <Button
            variant="ghost"
            size="sm"
            className="px-1 underline underline-offset-2"
            onClick={() => {
              props.onChange({ ...filters, key: undefined, criteria: undefined });
            }}
          >
            {t('clear_filters')}
          </Button>
        )}
        <div className="@container/save flex min-w-control flex-1 justify-end">
          {props.saveSearch}
        </div>
      </div>
    </div>
  );
}
