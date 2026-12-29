import { useChartSections } from '@sundae/app-songs/ui/web';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { ExternalLinkIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { MusicActions, OrderItem, RecallRequest, Volunteer } from '../../contracts';
import { safeResource } from '../../Order';

type Edit = { item: OrderItem; onChange: (item: OrderItem) => void };

export function SequenceEditor(props: Edit & { chart: string }) {
  const t = useTranslations('Planner');
  const sections = useChartSections(props.chart);
  const { item } = props;
  const sequence = item.sequence ?? [];
  const name = (position: number) =>
    [position + 1, sections[position]?.title].filter(Boolean).join(' · ');
  function update(next: number[]) {
    props.onChange({ ...item, sequence: next.length ? next : undefined });
  }
  if (!sections.length) {
    return null;
  }
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="text-label">{t('sequence')}</legend>
      <p className="text-caption text-subtle-foreground">{t('sequence_hint')}</p>
      <div className="flex flex-wrap gap-1">
        {sections.map(({ position }) => (
          <Button
            key={position}
            variant="outline"
            disabled={sequence.length >= 64}
            onClick={() => {
              update([...sequence, position]);
            }}
          >
            {name(position)}
          </Button>
        ))}
      </div>
      <output className="flex flex-wrap gap-1 text-body-sm font-semibold text-primary">
        {sequence.length
          ? sequence.map((position, index) => (
              <span key={`${index}.${position}`} className="rounded-sm bg-accent px-2 py-1">
                {name(position)}
              </span>
            ))
          : t('chart_order')}
      </output>
      {sequence.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              update(sequence.slice(0, -1));
            }}
          >
            {t('undo_section')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              update([]);
            }}
          >
            {t('reset_sequence')}
          </Button>
        </div>
      )}
    </fieldset>
  );
}

export function Resources(props: { item: OrderItem }) {
  const t = useTranslations('Planner');
  return (
    <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-body-sm empty:hidden">
      {(['recording', 'resource'] as const).map((field) => {
        const url = props.item[field];
        return url && safeResource(url) ? (
          <a
            key={field}
            className="text-primary underline underline-offset-2"
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
          >
            {t(field)} · {new URL(url).host}{' '}
            <ExternalLinkIcon className="inline size-3" aria-hidden="true" />
            <span className="sr-only">{t('external_link')}</span>
            <span className="hidden print:block">{url}</span>
          </a>
        ) : null;
      })}
    </div>
  );
}

export function ResourceFields(props: Edit) {
  const t = useTranslations('Planner');
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="text-label">{t('rehearsal_links')}</legend>
      <p className="text-caption text-subtle-foreground">{t('links_hint')}</p>
      {(['recording', 'resource'] as const).map((field) => {
        const url = props.item[field];
        return (
          <Field
            key={field}
            label={t(field)}
            error={url && !safeResource(url) ? t('invalid_link') : undefined}
          >
            <Input
              type="url"
              maxLength={2048}
              value={url ?? ''}
              onChange={(event) => {
                props.onChange({
                  ...props.item,
                  [field]: event.target.value.trim() || undefined,
                });
              }}
            />
          </Field>
        );
      })}
    </fieldset>
  );
}

export function MemberSelect(props: {
  members?: Volunteer[];
  memberId?: string;
  leader: string;
  onChange: (person?: Volunteer) => void;
}) {
  const t = useTranslations('Planner');
  const people = props.members ?? [];
  if (!people.length && !props.memberId) {
    return null;
  }
  return (
    <Field label={t('song_leader')}>
      <NativeSelect
        value={props.memberId ?? ''}
        onChange={(event) => {
          props.onChange(people.find((person) => person.userId === event.target.value));
        }}
      >
        <NativeSelectOption value="">{t('manual_leader')}</NativeSelectOption>
        {props.memberId && !people.some((person) => person.userId === props.memberId) && (
          <NativeSelectOption value={props.memberId}>
            {props.leader || t('unnamed')}
          </NativeSelectOption>
        )}
        {people.map((person) => (
          <NativeSelectOption key={person.userId} value={person.userId}>
            {person.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

function Suggestion(props: {
  request: RecallRequest;
  load: NonNullable<MusicActions['recall']>;
  onApply: (key: string) => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const [last, setLast] = useState<{ date: string; key: string } | null>(null);
  const load = useEffectEvent(async () => await props.load(props.request));
  // Remount for every leader, revision and key so a delayed reply cannot
  // suggest another musician's key in the current selection.
  useEffect(() => {
    let closed = false;
    async function fetchKey() {
      const result = await load().catch(() => null);
      if (!closed) {
        setLast(result);
      }
    }
    void fetchKey();
    return () => {
      closed = true;
    };
  }, []);
  return (
    last && (
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-2 rounded-md bg-accent p-3 text-body-sm text-accent-foreground"
      >
        <p className="basis-full">
          {t('recall_reason', {
            key: last.key,
            date: format.dateTime(new Date(last.date), {
              dateStyle: 'medium',
              timeZone: 'UTC',
            }),
          })}
        </p>
        <Button
          onClick={() => {
            props.onApply(last.key);
          }}
        >
          {t('apply_key', { key: last.key })}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setLast(null);
          }}
        >
          {t('keep_key', { key: props.request.key })}
        </Button>
      </div>
    )
  );
}

export function KeyRecall(props: Edit & { music?: MusicActions }) {
  const { revisionId, memberId, positionId, key } = props.item;
  if (!revisionId || !props.music?.recall || (!memberId && !positionId)) {
    return null;
  }
  const request = { revisionId, memberId, positionId, key };
  return (
    <Suggestion
      key={JSON.stringify(request)}
      request={request}
      load={props.music.recall}
      onApply={(value) => {
        props.onChange({ ...props.item, key: value });
      }}
    />
  );
}
