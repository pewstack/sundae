import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { Textarea } from '@sundae/design-system/components/textarea';
import { PencilIcon, PlusIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { transposeChart } from '../../Chart';
import type { Key } from '../../Chart';
import type { Song } from '../../Library';
import { Chart, KeySelect } from './Chart';

function ChartInput(props: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations('Songs');
  const field = useRef<HTMLTextAreaElement>(null);
  const [symbol, setSymbol] = useState('G');

  function insert() {
    const input = field.current;
    if (input) {
      input.setRangeText(`[${symbol.trim()}]`, input.selectionStart, input.selectionStart, 'end');
      props.onChange(input.value);
      input.focus();
    }
  }

  return (
    <div className="grid gap-3">
      <Field label={t('chart')} description={t('chart_hint')}>
        <Textarea
          ref={field}
          rows={8}
          value={props.value}
          onChange={(event) => {
            props.onChange(event.target.value);
          }}
          placeholder={t('chart_example')}
          required
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Label>
          {t('chord')}
          <Input
            className="w-24"
            value={symbol}
            onChange={(event) => {
              setSymbol(event.target.value);
            }}
          />
        </Label>
        <Button
          variant="outline"
          disabled={!/^[A-G][^\s[\]]*$/u.test(symbol.trim())}
          onClick={insert}
        >
          <PlusIcon aria-hidden="true" />
          {t('insert_chord')}
        </Button>
      </div>
      {props.value && <Chart chart={props.value} chords />}
    </div>
  );
}

function EditorForm(props: { song?: Song; draft: boolean; onSave: (song: Song) => void }) {
  const t = useTranslations('Songs');
  const [chart, setChart] = useState(props.song?.chart ?? '');
  const [key, setKey] = useState<Key>(props.song?.key ?? 'G');
  const [error, setError] = useState(false);
  return (
    <form
      className="grid gap-5"
      data-unsaved="true"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        function text(name: string) {
          const value = fields.get(name);
          return typeof value === 'string' ? value.trim() : '';
        }
        const title = text('title');
        if ((!title && !props.draft) || !chart.trim()) {
          setError(true);
          return;
        }
        props.onSave({
          id: props.song?.id ?? crypto.randomUUID(),
          title: title || t('untitled'),
          writer: text('writer'),
          arrangement: text('arrangement') || t('acoustic'),
          tempo: Number(fields.get('tempo')),
          key,
          chart: chart.trim(),
          revision: (props.song?.revision ?? 0) + 1,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('title')}>
          <Input
            name="title"
            defaultValue={props.song?.title}
            placeholder={props.draft ? t('untitled') : undefined}
            required={!props.draft}
          />
        </Field>
        <Field label={t('writer')}>
          <Input name="writer" defaultValue={props.song?.writer} />
        </Field>
        <Field label={t('arrangement')}>
          <Input name="arrangement" defaultValue={props.song?.arrangement ?? t('acoustic')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Label className="grid">
            {t('key')}
            <KeySelect
              label={t('key')}
              value={key}
              onChange={(next) => {
                setChart(transposeChart(chart, { from: key, to: next }));
                setKey(next);
              }}
            />
          </Label>
          <Field label={t('tempo')}>
            <Input
              type="number"
              min={30}
              max={300}
              name="tempo"
              defaultValue={props.song?.tempo ?? 84}
              required
            />
          </Field>
        </div>
      </div>
      <ChartInput value={chart} onChange={setChart} />
      {error && (
        <p role="alert" className="text-body-sm text-destructive">
          {t('missing_fields')}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t('cancel')}</Button>
        </DialogClose>
        <Button type="submit">{t(props.draft ? 'save_draft' : 'save_song')}</Button>
      </DialogFooter>
    </form>
  );
}

export function SongEditor(props: { song?: Song; draft: boolean; onSave: (song: Song) => void }) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const label = props.song ? t('edit') : t(props.draft ? 'new_draft' : 'new_song');
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {props.song ? (
          <Button size="icon" className="size-11" variant="ghost" aria-label={label} title={label}>
            <PencilIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button>
            <PlusIcon aria-hidden="true" />
            {label}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{t(props.draft ? 'private_hint' : 'library_hint')}</DialogDescription>
        </DialogHeader>
        <EditorForm
          {...props}
          onSave={(song) => {
            props.onSave(song);
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
