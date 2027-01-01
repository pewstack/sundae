import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  MinusCircleIcon,
  PlusIcon,
  Repeat1Icon,
  Undo2Icon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { chartSections, lyrics, plainText, transposeChart } from '../../Chart';
import type { CollectionEntry, Song } from '../../contracts';
import { maxSequenceLength } from '../../Limits';
import { validSequence } from '../../Sequence';
import { Chart, SectionMarker, useChartSections } from './Chart';
import { SaveError } from './SaveError';

type Row = { id: string; position: number };

function initialRows(order: readonly number[]) {
  return order.map((position, index) => ({ id: String(index), position }));
}

function SequenceRows(props: {
  rows: Row[];
  sections: ReturnType<typeof useChartSections>;
  onChange: (rows: Row[]) => void;
}) {
  const t = useTranslations('Songs');
  const { rows, sections, onChange } = props;
  const included = new Set(rows.map((row) => row.position));
  const omitted = sections.filter((section) => !included.has(section.position));
  const full = rows.length >= maxSequenceLength;
  const name = (position: number) => {
    const title = sections[position]?.title ?? '';
    return title || t('section', { number: position + 1 });
  };

  function insert(index: number, position: number) {
    onChange(rows.toSpliced(index, 0, { id: crypto.randomUUID(), position }));
  }
  function move(index: number, offset: number) {
    const row = rows[index];
    if (row) {
      onChange(rows.toSpliced(index, 1).toSpliced(index + offset, 0, row));
    }
  }

  return (
    <div className="min-w-0 md:max-h-[54dvh] md:overflow-y-auto">
      <output className="sr-only">{rows.map((row) => name(row.position)).join(' · ')}</output>
      <ol className="divide-y divide-border">
        {rows.map(({ id, position }, index) => {
          const title = name(position);
          const section = sections[position];
          const line = lyrics(plainText(section?.lines[0] ?? ''));
          const actions = [
            {
              label: t('move_up'),
              Icon: ArrowUpIcon,
              disabled: index === 0,
              run: () => {
                move(index, -1);
              },
            },
            {
              label: t('move_down'),
              Icon: ArrowDownIcon,
              disabled: index === rows.length - 1,
              run: () => {
                move(index, 1);
              },
            },
            {
              label: t('repeat_section'),
              Icon: Repeat1Icon,
              disabled: full,
              run: () => {
                insert(index + 1, position);
              },
            },
            {
              label: t('omit_section'),
              Icon: MinusCircleIcon,
              disabled: rows.length === 1,
              run: () => {
                onChange(rows.toSpliced(index, 1));
              },
            },
          ];
          return (
            <li key={id} className="flex flex-wrap items-center gap-x-2 py-1">
              <div className="flex min-w-0 flex-1 basis-32 items-center gap-2">
                <span data-numeric className="text-caption">
                  {index + 1}
                </span>
                <SectionMarker title={title} color={section?.color} />
                <div className="min-w-0">
                  <p className="text-label">{title}</p>
                  <p className="truncate text-caption text-subtle-foreground">{line}</p>
                </div>
              </div>
              <div className="ms-auto flex">
                {actions.map(({ label, Icon, disabled, run }) => (
                  <Button
                    key={label}
                    variant="ghost"
                    size="icon"
                    className="size-11 -outline-offset-2"
                    title={label}
                    aria-label={`${label} · ${index + 1} · ${title}`}
                    disabled={disabled}
                    onClick={run}
                  >
                    <Icon aria-hidden="true" />
                  </Button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      {omitted.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {omitted.map(({ position }) => (
            <Button
              key={position}
              variant="outline"
              disabled={full}
              onClick={() => {
                insert(rows.length, position);
              }}
            >
              <PlusIcon aria-hidden="true" />
              {t('restore_section', { name: name(position), number: position + 1 })}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SequenceEditor(props: {
  entry: CollectionEntry;
  song: Song;
  pending: boolean;
  onSave: (sequence?: readonly number[]) => void;
}) {
  const t = useTranslations('Songs');
  const { song, entry } = props;
  const sections = useChartSections(song.chart);
  const original = sections.map((section) => section.position);
  const [rows, setRows] = useState(() => initialRows(entry.sequence ?? original));
  const order = rows.map((row) => row.position);
  const custom = order.length !== original.length || order.some((value, index) => value !== index);
  const sequence = custom ? order : undefined;
  const changed = sequence?.join(',') !== entry.sequence?.join(',');
  const valid = !sequence || validSequence(chartSections(song.chart), sequence);

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {t('edit_sequence')} · {song.title}
        </DialogTitle>
        <DialogDescription>{t('sequence_hint')}</DialogDescription>
      </DialogHeader>
      <fieldset disabled={props.pending} className="grid min-w-0 gap-4 md:grid-cols-2">
        <SequenceRows rows={rows} sections={sections} onChange={setRows} />
        <section
          aria-label={t('chart_preview')}
          className="min-w-0 rounded-md bg-muted p-3 md:max-h-[54dvh] md:overflow-y-auto"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll the preview.
          tabIndex={0}
        >
          <h3 className="mb-3 text-heading-4">
            {t('chart_preview')} · {entry.key}
          </h3>
          {valid ? (
            <Chart
              chart={transposeChart(song.chart, { from: song.key, to: entry.key })}
              chords
              sequence={sequence}
            />
          ) : (
            <Alert variant="warning">{t('sequence_invalid')}</Alert>
          )}
        </section>
      </fieldset>
      {rows.length >= maxSequenceLength && (
        <Alert variant="warning">{t('sequence_limit', { count: maxSequenceLength })}</Alert>
      )}
      <SaveError />
      <DialogFooter>
        <Button
          className="me-auto"
          variant="ghost"
          disabled={!custom || props.pending}
          onClick={() => {
            setRows(initialRows(original));
          }}
        >
          <Undo2Icon aria-hidden="true" />
          {t('reset_sequence')}
        </Button>
        <DialogClose asChild>
          <Button variant="outline" disabled={props.pending}>
            {t('cancel')}
          </Button>
        </DialogClose>
        <Button
          disabled={!changed || !valid}
          loading={props.pending}
          onClick={() => {
            props.onSave(sequence);
          }}
        >
          {t('save_sequence')}
        </Button>
      </DialogFooter>
    </>
  );
}
