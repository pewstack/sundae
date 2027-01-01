import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@sundae/design-system/components/popover';
import { BookmarkIcon, BookmarkPlusIcon, ChevronDownIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { LibraryFilters, PreferenceEdit, SavedSearch, SongsView } from '../../contracts';
import { maxDetailLength } from '../../Limits';
import { SaveError } from './SaveError';

type SearchProps = {
  searches: SavedSearch[];
  onPreference: (edit: PreferenceEdit) => Promise<boolean>;
};

export function SavedSearches(
  props: SearchProps & {
    onBrowse: (filters: LibraryFilters, view: SongsView) => void;
  },
) {
  const t = useTranslations('Songs');
  const [removing, setRemoving] = useState(false);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="-ms-2 px-2">
          <BookmarkIcon aria-hidden="true" />
          {t('saved_searches')}
          <ChevronDownIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="gap-1 p-1" aria-label={t('saved_searches')} data-private="">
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
              variant="destructive-ghost"
              aria-label={t('remove_search', { name: item.name })}
              disabled={removing}
              onClick={async () => {
                setRemoving(true);
                await props.onPreference({ setting: 'removeSearch', name: item.name });
                setRemoving(false);
              }}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          </div>
        ))}
        <SaveError />
      </PopoverContent>
    </Popover>
  );
}

export function SaveSearch(props: SearchProps & { filters: LibraryFilters; view: SongsView }) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const search = props.view.search?.trim() ?? '';
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const saved = await props.onPreference({
      setting: 'search',
      value: {
        name: name.trim(),
        search,
        filters: { ...props.filters, page: 0 },
        archived: Boolean(props.view.archived),
      },
    });
    setSaving(false);
    if (saved) {
      setOpen(false);
    }
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setName('');
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1 px-0.5" title={t('save_search')}>
          <BookmarkPlusIcon aria-hidden="true" className="size-3.5" />
          <span className="@max-[5.5rem]/save:sr-only">{t('save_search')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t('save_search')} data-private="">
        <form className="grid gap-3" onSubmit={submit}>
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
          <SaveError />
          <Button
            type="submit"
            loading={saving}
            disabled={!name.trim() || search.length > maxDetailLength}
          >
            {t(
              props.searches.some((item) => item.name === name.trim())
                ? 'replace_search'
                : 'save_search',
            )}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
