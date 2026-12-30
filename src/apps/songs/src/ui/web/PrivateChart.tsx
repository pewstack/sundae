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
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { cn } from '@sundae/design-system/lib/utils';
import { EyeIcon, EyeOffIcon, LockKeyholeIcon, NotebookPenIcon, Trash2Icon } from 'lucide-react';
import { use, useState } from 'react';
import { useTranslations } from 'use-intl';
import { maxNoteLength } from '../../Annotations';
import type { Annotation, Ink, Note } from '../../Annotations';
import type { ChartTarget } from '../../contracts';
import { AnnotationContext, InkPicker, inks, useAnnotationSave } from './AnnotationLayer';
import { Chart, useChartSections } from './Chart';

type NoteProps = {
  target: ChartTarget;
  chart: string;
  sequence?: readonly number[];
  occurrence?: number;
  existing?: Annotation & { mark: Note };
  large?: boolean;
};

function NoteForm(props: NoteProps & { close: () => void }) {
  const t = useTranslations('Songs');
  const sections = useChartSections(props.chart, props.sequence);
  const locations = Map.groupBy(sections.entries(), ([, item]) => item);
  const { existing } = props;
  const [text, setText] = useState(existing?.mark.text ?? '');
  const [color, setColor] = useState<Ink>(existing?.mark.color ?? 'amber');
  const [section, setSection] = useState(
    existing ? existing.mark.section : (sections[props.occurrence ?? -1]?.position ?? null),
  );
  const { save, pending, error } = useAnnotationSave(props.target);
  async function submit(mark: Note | null) {
    if (await save(mark, existing)) {
      props.close();
    }
  }
  return (
    <DialogContent data-private="" className="print:hidden">
      <DialogHeader>
        <DialogTitle>{t(existing ? 'edit_note' : 'add_note')}</DialogTitle>
        <DialogDescription>{t('note_privacy')}</DialogDescription>
      </DialogHeader>
      <Field label={t('note_location')}>
        <NativeSelect
          value={section ?? ''}
          onChange={(event) => {
            setSection(event.target.value === '' ? null : Number(event.target.value));
          }}
        >
          <NativeSelectOption value="">{t('whole_chart')}</NativeSelectOption>
          {[...locations].map(([item, appearances]) => (
            <NativeSelectOption key={item.position} value={item.position}>
              {appearances.map(([index]) => index + 1).join(', ')} ·{' '}
              {item.title || t('section', { number: item.position + 1 })}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('performance_note')}>
        <Textarea
          value={text}
          maxLength={maxNoteLength}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </Field>
      <InkPicker color={color} onChange={setColor} />
      {error && <p role="alert">{error}</p>}
      <DialogFooter>
        {existing && (
          <Button
            variant="destructive-ghost"
            className="me-auto"
            disabled={pending}
            onClick={() => {
              void submit(null);
            }}
          >
            <Trash2Icon aria-hidden="true" />
            {t('delete_mark')}
          </Button>
        )}
        <DialogClose asChild>
          <Button variant="outline" disabled={pending}>
            {t('cancel')}
          </Button>
        </DialogClose>
        <Button
          loading={pending}
          disabled={!text.trim()}
          onClick={() => {
            void submit({ kind: 'note', color, text: text.trim(), section });
          }}
        >
          {t('save_mark')}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function NoteButton(props: NoteProps) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const note = props.existing?.mark;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {note ? (
          <Button
            variant="ghost"
            className={cn(
              'mb-2 w-full min-w-0 justify-start border-s-4 bg-muted text-start whitespace-pre-wrap text-foreground print:hidden',
              props.large && 'text-xl',
            )}
            style={{ borderColor: inks[note.color] }}
            title={t('edit_note')}
          >
            <LockKeyholeIcon aria-label={t('edit_note')} />
            <span className="min-w-0 wrap-anywhere">{note.text}</span>
          </Button>
        ) : (
          <Button variant="ghost" size="sm">
            <NotebookPenIcon aria-hidden="true" />
            {t('add_note')}
          </Button>
        )}
      </DialogTrigger>
      {open && (
        <NoteForm
          {...props}
          close={() => {
            setOpen(false);
          }}
        />
      )}
    </Dialog>
  );
}

export function PrivateChart(
  props: React.ComponentProps<typeof Chart> & { target: ChartTarget; children?: React.ReactNode },
) {
  const t = useTranslations('Songs');
  const layer = use(AnnotationContext);
  const [hidden, setHidden] = useState(false);
  if (!layer) {
    return <Chart {...props} />;
  }
  const notes = layer.items.filter(
    (item): item is Annotation & { mark: Note } =>
      item.revisionId === props.target.revisionId && item.mark.kind === 'note',
  );
  const grouped = Map.groupBy(notes, (item) => item.mark.section);
  function renderNotes(section: number | null) {
    return (
      !hidden &&
      grouped.get(section)?.map((item) => <NoteButton key={item.id} {...props} existing={item} />)
    );
  }
  return (
    <>
      <div className="min-w-0 shrink-0 print:hidden">
        <div className="flex flex-wrap items-center gap-1">
          <NoteButton {...props} />
          {!!notes.length && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setHidden(!hidden);
              }}
            >
              {hidden ? <EyeIcon aria-hidden="true" /> : <EyeOffIcon aria-hidden="true" />}
              {t(hidden ? 'show_notes' : 'hide_notes')}
            </Button>
          )}
          {props.children}
        </div>
        {renderNotes(null)}
      </div>
      <Chart {...props} renderNotes={renderNotes} />
    </>
  );
}
