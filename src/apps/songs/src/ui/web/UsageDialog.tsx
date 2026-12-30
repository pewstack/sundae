import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { Textarea } from '@sundae/design-system/components/textarea';
import { ClipboardListIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Key } from '../../Chart';
import type {
  Song,
  SongsActions,
  SongsChange,
  UsageEntry,
  UsageQuery,
  UsageReport,
} from '../../contracts';
import { pageSize } from '../../Library';
import { maxCcliLength, maxCreditsLength, maxDetailLength, maxUsageCount } from '../../Limits';
import { categories } from '../../Usage';
import { KeySelect } from './Chart';
import { SaveError } from './SaveError';
import { useSongLookup } from './useSongLookup';

type UsageProps = {
  song?: Song;
  performanceKey?: Key;
  onSave?: (change: SongsChange) => Promise<boolean>;
  exportUsage?: SongsActions['exportUsage'];
};

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function newEntry(song: Song, key = song.key): UsageEntry {
  return {
    id: crypto.randomUUID(),
    version: 0,
    date: today(),
    key,
    printed: 0,
    projected: 0,
    recorded: 0,
    translated: 0,
    songId: song.songId,
    arrangementId: song.id,
    revisionId: song.revisionId,
    arrangement: song.arrangement,
    title: song.title,
    revision: song.revision,
    credits: song.credits,
    source: song.source,
    ccli: song.ccli ?? '',
    writer: song.writer,
    artist: song.artist,
  };
}

function EntryTitle(props: { entry: UsageEntry }) {
  const t = useTranslations('Songs');
  const { entry } = props;
  return (
    <div>
      <h3 className="text-heading-4">{entry.title}</h3>
      <p className="text-subtle-foreground">
        {t('arrangement_revision', { name: entry.arrangement, revision: entry.revision })}
        {entry.writer && <> · {entry.writer}</>}
      </p>
    </div>
  );
}

function UsageForm(props: {
  entry: UsageEntry;
  onSave: NonNullable<UsageProps['onSave']>;
  onBack: () => void;
}) {
  const t = useTranslations('Songs');
  const { entry } = props;
  const [key, setKey] = useState(entry.key);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  async function save(change: SongsChange) {
    setSaving(true);
    if (await props.onSave(change)) {
      props.onBack();
    }
    setSaving(false);
  }
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => {
      const field = data.get(name);
      return typeof field === 'string' ? field : '';
    };
    await save({
      type: 'usage',
      entry: {
        id: entry.id,
        version: entry.version,
        revisionId: entry.revisionId,
        date: value('date'),
        key,
        printed: Number(value('printed')),
        projected: Number(value('projected')),
        recorded: Number(value('recorded')),
        translated: Number(value('translated')),
        source: value('source'),
        credits: value('credits'),
        ccli: value('ccli'),
      },
    });
  }
  return (
    <form className="grid min-w-0 gap-3" onSubmit={submit}>
      <EntryTitle entry={entry} />
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <Field label={t('use_date')}>
          <Input type="date" name="date" required max={today()} defaultValue={entry.date} />
        </Field>
        <Label className="grid gap-1">
          {t('use_key')}
          <KeySelect label={t('use_key')} value={key} allModes onChange={setKey} />
        </Label>
      </div>
      <fieldset className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
        <legend className="mb-2 text-subtle-foreground">{t('use_counts')}</legend>
        {categories.map((category) => (
          <Field key={category} label={t(category)}>
            <Input
              type="number"
              name={category}
              min={0}
              max={maxUsageCount}
              required
              defaultValue={entry[category]}
            />
          </Field>
        ))}
      </fieldset>
      <Field label={t('ccli')}>
        <Input
          name="ccli"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={maxCcliLength}
          defaultValue={entry.ccli}
        />
      </Field>
      <Field label={t('source')}>
        <Input name="source" maxLength={maxDetailLength} defaultValue={entry.source} />
      </Field>
      <Field label={t('credits')}>
        <Textarea
          name="credits"
          rows={2}
          maxLength={maxCreditsLength}
          defaultValue={entry.credits}
        />
      </Field>
      <SaveError />
      <DialogFooter>
        {entry.version > 0 && (
          <Button
            variant={removing ? 'destructive' : 'destructive-ghost'}
            className="me-auto"
            disabled={saving}
            onClick={() => {
              if (removing) {
                void save({ type: 'removeUsage', id: entry.id, version: entry.version });
              } else {
                setRemoving(true);
              }
            }}
          >
            {t(removing ? 'confirm_delete_use' : 'delete_use')}
          </Button>
        )}
        <Button variant="outline" disabled={saving} onClick={props.onBack}>
          {t('cancel')}
        </Button>
        <Button type="submit" loading={saving}>
          {t('save_use')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ExportUsage(props: {
  query: UsageQuery;
  exportUsage: NonNullable<UsageProps['exportUsage']>;
}) {
  const t = useTranslations('Songs');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setPending(true);
    const url = await props.exportUsage(props.query).catch(() => null);
    setPending(false);
    setFailed(!url);
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.download = 'songs.csv';
      link.click();
    }
  }
  return (
    <div>
      <Button variant="outline" loading={pending} onClick={download}>
        {t('export_usage')}
      </Button>
      {failed && <p role="alert">{t('export_failed')}</p>}
    </div>
  );
}

function Totals(props: { totals: UsageReport['totals'] }) {
  const t = useTranslations('Songs');
  const format = useFormatter();
  return (
    <dl
      className="grid grid-cols-2 gap-2 rounded-md bg-player p-3 sm:grid-cols-5"
      aria-live="polite"
    >
      {(['uses', ...categories] as const).map((field) => (
        <div key={field}>
          <dt className="text-caption text-subtle-foreground">{t(field)}</dt>
          <dd className="text-heading-3" data-numeric>
            {format.number(props.totals[field])}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function History(props: {
  query: UsageQuery;
  onEdit?: (entry: UsageEntry) => void;
  exportUsage?: UsageProps['exportUsage'];
}) {
  const t = useTranslations('Songs');
  const format = useFormatter();
  const [requestedPage, setRequestedPage] = useState(0);
  const result = useSongLookup({ type: 'usage', query: props.query, page: requestedPage });
  if (result === undefined) {
    return <output>{t('loading')}</output>;
  }
  if (result?.type !== 'usage' || !result.report) {
    return <p role="alert">{t('load_failed')}</p>;
  }
  const { page, entries, totals } = result.report;
  return (
    <>
      <Totals totals={totals} />
      {props.exportUsage && totals.uses > 0 && (
        <ExportUsage query={props.query} exportUsage={props.exportUsage} />
      )}
      {totals.uses === 0 && <p>{t('no_usage')}</p>}
      <ol className="divide-y divide-border">
        {entries.map((entry) => (
          <li key={entry.id} className="grid gap-1 py-3">
            <div className="flex items-start justify-between gap-2">
              <EntryTitle entry={entry} />
              {props.onEdit && (
                <Button variant="outline" size="sm" onClick={() => props.onEdit?.(entry)}>
                  {t('correct_use')}
                </Button>
              )}
            </div>
            <p className="text-label">
              <time dateTime={entry.date}>
                {format.dateTime(new Date(entry.date), { dateStyle: 'medium', timeZone: 'UTC' })}
              </time>
              {' · '}
              {t('use_key')} {entry.key}
            </p>
            <p>{categories.map((field) => `${t(field)} ${entry[field]}`).join(' · ')}</p>
            {entry.ccli && (
              <p>
                {t('ccli')} {entry.ccli}
              </p>
            )}
            {entry.source && (
              <p>
                {t('source')} · {entry.source}
              </p>
            )}
            {entry.credits && <p className="whitespace-pre-line">{entry.credits}</p>}
          </li>
        ))}
      </ol>
      {totals.uses > pageSize && (
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            variant="outline"
            disabled={!page}
            onClick={() => {
              setRequestedPage(page - 1);
            }}
          >
            {t('previous_page')}
          </Button>
          <Button
            variant="outline"
            disabled={(page + 1) * pageSize >= totals.uses}
            onClick={() => {
              setRequestedPage(page + 1);
            }}
          >
            {t('next_page')}
          </Button>
        </div>
      )}
    </>
  );
}

function UsageContent(props: UsageProps) {
  const t = useTranslations('Songs');
  const { song } = props;
  const [edit, setEdit] = useState<UsageEntry>();
  const [current, setCurrent] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const query = {
    songId: song?.songId,
    arrangementId: current ? song?.id : undefined,
    from: from || undefined,
    to: to || undefined,
  };
  if (edit && props.onSave) {
    return (
      <UsageForm
        entry={edit}
        onSave={props.onSave}
        onBack={() => {
          setEdit(undefined);
        }}
      />
    );
  }
  return (
    <>
      {song && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="flex min-h-control items-center gap-2">
            <Checkbox
              checked={current}
              onCheckedChange={(checked) => {
                setCurrent(checked === true);
              }}
            />
            {t('only_arrangement', { name: song.arrangement })}
          </Label>
          {props.onSave && (
            <Button
              onClick={() => {
                setEdit(newEntry(song, props.performanceKey));
              }}
            >
              {t('record_use')}
            </Button>
          )}
        </div>
      )}
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <Field label={t('date_from')}>
          <Input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => {
              setFrom(event.target.value);
            }}
          />
        </Field>
        <Field label={t('date_to')}>
          <Input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => {
              setTo(event.target.value);
            }}
          />
        </Field>
      </div>
      {from && to && from > to ? (
        <p role="alert">{t('invalid_range')}</p>
      ) : (
        <History
          key={JSON.stringify(query)}
          query={query}
          onEdit={props.onSave && setEdit}
          exportUsage={props.exportUsage}
        />
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t('close')}</Button>
        </DialogClose>
      </DialogFooter>
    </>
  );
}

export function UsageDialog(props: UsageProps) {
  const t = useTranslations('Songs');
  const title = t(props.song ? 'usage_history' : 'usage_report');
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" className="shrink-0 justify-start text-primary">
          <ClipboardListIcon aria-hidden="true" />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl" data-private="">
        <DialogTitle>
          {title}
          {props.song && <> · {props.song.title}</>}
        </DialogTitle>
        <DialogDescription>{t(props.song ? 'usage_hint' : 'report_hint')}</DialogDescription>
        <UsageContent {...props} />
      </DialogContent>
    </Dialog>
  );
}
