import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@sundae/design-system/components/popover';
import { ListFilterIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { keys } from '../../Chart';
import type {
  LibraryCriteria,
  LibraryFilters,
  PreferenceEdit,
  SavedSearch,
  SongsView,
} from '../../contracts';
import { initialFilters } from '../../Library';
import { maxDetailLength, maxMeterLength, maxTempo, minTempo } from '../../Limits';
import { SaveError } from './SaveError';

type FilterProps = {
  filters: LibraryFilters;
  view: SongsView;
  archive?: React.ReactNode;
  searches: SavedSearch[];
  onBrowse: (filters: LibraryFilters, view: SongsView) => void;
  onPreference: (edit: PreferenceEdit) => Promise<boolean>;
  onRefresh: () => void;
};

function AdvancedFields(props: { criteria?: LibraryCriteria }) {
  const t = useTranslations('Songs');
  const { criteria } = props;
  const [never, setNever] = useState(Boolean(criteria?.never));
  return (
    <>
      <Field label={t('filter_tags')} className="col-span-2">
        <Input name="tags" defaultValue={criteria?.tags} maxLength={maxDetailLength} />
      </Field>
      {(['artist', 'language'] as const).map((field) => (
        <Field key={field} label={t(field)}>
          <Input name={field} defaultValue={criteria?.[field]} maxLength={maxDetailLength} />
        </Field>
      ))}
      {(['minTempo', 'maxTempo'] as const).map((field) => (
        <Field key={field} label={t(field === 'minTempo' ? 'tempo_from' : 'tempo_to')}>
          <Input
            type="number"
            name={field}
            min={minTempo}
            max={maxTempo}
            defaultValue={criteria?.[field]}
          />
        </Field>
      ))}
      <fieldset className="col-span-2 grid min-w-0 grid-cols-2 gap-2">
        <legend className="mb-1 text-label">{t('last_use')}</legend>
        {(['from', 'to'] as const).map((field) => (
          <Field key={field} label={t(field === 'from' ? 'date_from' : 'date_to')}>
            <Input type="date" disabled={never} name={field} defaultValue={criteria?.[field]} />
          </Field>
        ))}
        <Label className="col-span-2 flex min-h-control items-center gap-2">
          <Checkbox
            checked={never}
            name="never"
            onCheckedChange={(checked) => {
              setNever(checked === true);
            }}
          />
          {t('never_used')}
        </Label>
      </fieldset>
    </>
  );
}

function readCriteria(data: FormData): LibraryCriteria | undefined {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  };
  const criteria = {
    tags: text('tags'),
    artist: text('artist'),
    language: text('language'),
    meter: text('meter'),
    minTempo: Number(text('minTempo')) || undefined,
    maxTempo: Number(text('maxTempo')) || undefined,
    from: text('from'),
    to: text('to'),
    never: data.has('never') || undefined,
  };
  return Object.values(criteria).some(Boolean) ? criteria : undefined;
}

function FilterForm(props: FilterProps & { close: () => void }) {
  const t = useTranslations('Songs');
  const { filters, view } = props;
  const [invalid, setInvalid] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const search = view.search?.trim() ?? '';
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const criteria = readCriteria(data);
    if (
      (criteria?.minTempo && criteria.maxTempo && criteria.minTempo > criteria.maxTempo) ||
      (criteria?.from && criteria.to && criteria.from > criteria.to)
    ) {
      setInvalid(true);
      return;
    }
    const next = { ...filters, criteria, page: 0 };
    if (event.nativeEvent.submitter?.getAttribute('name') === 'save') {
      setSaving(true);
      const saved = await props.onPreference({
        setting: 'search',
        value: { name: name.trim(), search, filters: next, archived: Boolean(view.archived) },
      });
      setSaving(false);
      if (!saved) {
        return;
      }
    }
    props.onBrowse(next, view);
    props.close();
  }
  return (
    <form className="grid min-w-0 grid-cols-2 gap-2" onSubmit={submit}>
      <Field label={t('original_key')}>
        <NativeSelect
          value={filters.key ?? ''}
          onChange={(event) => {
            const key = keys.find((note) => note === event.target.value);
            props.onBrowse({ ...filters, key, page: 0 }, view);
          }}
        >
          <NativeSelectOption value="">{t('all_keys')}</NativeSelectOption>
          {keys.map((note) => (
            <NativeSelectOption key={note}>{note}</NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('meter')}>
        <Input name="meter" defaultValue={filters.criteria?.meter} maxLength={maxMeterLength} />
      </Field>
      <AdvancedFields criteria={filters.criteria} />
      {invalid && (
        <p role="alert" className="col-span-2 text-destructive">
          {t('invalid_range')}
        </p>
      )}
      <PopoverClose asChild>
        <Button
          variant="outline"
          onClick={() => {
            props.onBrowse(initialFilters, { archived: view.archived });
          }}
        >
          {t('clear_search')}
        </Button>
      </PopoverClose>
      <Button type="submit" disabled={saving}>
        {t('apply_filters')}
      </Button>
      <div className="col-span-2 grid gap-2 border-t border-border pt-3">
        <Field label={t('search_name')} description={t('private_search')}>
          <Input
            value={name}
            maxLength={maxDetailLength}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </Field>
        {search.length > maxDetailLength && (
          <p>{t('shorten_search', { count: maxDetailLength })}</p>
        )}
        <Button
          type="submit"
          variant="outline"
          name="save"
          loading={saving}
          disabled={!name.trim() || search.length > maxDetailLength}
        >
          {t(
            props.searches.some((item) => item.name === name.trim())
              ? 'replace_search'
              : 'save_search',
          )}
        </Button>
      </div>
    </form>
  );
}

export function FilterMenu(props: FilterProps) {
  const t = useTranslations('Songs');
  const { filters, view } = props;
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id="songs-filter"
          size="icon"
          variant={filters.key || filters.criteria || view.archived ? 'secondary' : 'outline'}
          aria-label={t('filter')}
          title={t('filter')}
        >
          <ListFilterIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96" align="end" aria-label={t('filter')} data-private="">
        {props.searches.length > 0 && (
          <details>
            <summary className="cursor-pointer text-label">{t('saved_searches')}</summary>
            {props.searches.map((item) => (
              <div key={item.name} className="flex items-center">
                <PopoverClose asChild>
                  <Button
                    variant="ghost"
                    className="min-w-0 flex-1 justify-start text-start"
                    onClick={() => {
                      props.onBrowse(item.filters, item);
                    }}
                  >
                    {item.name}
                  </Button>
                </PopoverClose>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t('remove_search', { name: item.name })}
                  onClick={() => {
                    void props.onPreference({ setting: 'removeSearch', name: item.name });
                  }}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </div>
            ))}
          </details>
        )}
        <FilterForm
          {...props}
          close={() => {
            setOpen(false);
          }}
        />
        <SaveError />
        <div className="flex flex-wrap justify-between">
          {props.archive && <PopoverClose asChild>{props.archive}</PopoverClose>}
          <PopoverClose asChild>
            <Button variant="ghost" onClick={props.onRefresh}>
              <RefreshCwIcon aria-hidden="true" />
              {t('refresh')}
            </Button>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  );
}
