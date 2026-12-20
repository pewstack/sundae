import { Button } from '@sundae/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import { LightbulbIcon, PlusIcon, Redo2Icon, Undo2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { lyrics } from '../../Chart';
import type { Key } from '../../Chart';
import { lyricRows } from '../../ChartStructure';
import { palette, placeChord } from '../../Composition';
import { ChordPicker, LyricLine } from './LyricLine';
import { AddSections, SectionActions } from './SongStructure';
import type { StructureProps } from './SongStructure';

type ToolbarProps = {
  chords: string[];
  onInsert: (symbol: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
};

function ChordBar(props: ToolbarProps) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border/70 bg-player/80 px-2.5 py-2 text-heading">
      {props.chords.length > 0 && (
        <span className="me-1 text-label @max-xl/score:sr-only">{t('insert_chord')}</span>
      )}
      {props.chords.map((symbol) => (
        <Button
          key={symbol}
          variant="outline"
          className="min-w-control px-2.5"
          onClick={() => {
            props.onInsert(symbol);
          }}
        >
          {symbol}
        </Button>
      ))}
      {props.chords.length > 0 && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              size="icon"
              variant="outline"
              aria-label={t('custom_chord')}
              title={t('custom_chord')}
            >
              <PlusIcon aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            data-private=""
            aria-label={t('custom_chord')}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
            }}
          >
            <ChordPicker
              chords={props.chords}
              onChoose={(symbol) => {
                setOpen(false);
                props.onInsert(symbol);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
      <div className="ms-auto flex gap-1 border-s border-border ps-2 [&_button:disabled]:bg-transparent">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('undo')}
          title={t('undo')}
          disabled={!props.onUndo}
          onClick={props.onUndo}
        >
          <Undo2Icon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('redo')}
          title={t('redo')}
          disabled={!props.onRedo}
          onClick={props.onRedo}
        >
          <Redo2Icon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function Cues(props: { values: string[] }) {
  return props.values.map((cue, index) => (
    <p key={index} className="px-1 text-body-sm text-subtle-foreground italic">
      {cue}
    </p>
  ));
}

export function SectionEditor(
  props: StructureProps & {
    songKey: Key;
    onImport?: (value: string) => void;
    onUndo?: () => void;
    onRedo?: () => void;
  },
) {
  const t = useTranslations('Songs');
  const panel = useRef<HTMLDivElement>(null);
  const cursor = useRef({ line: 0, at: 0 });
  const { active, sections } = props;
  const section = sections[active];
  if (!section) {
    return null;
  }
  const sourceIndex = section.repeatOf ?? active;
  const source = sections[sourceIndex];
  const lines = source?.lines ?? [];
  const { rows, cues } = lyricRows(lines);
  const chords = palette(props.songKey);

  function focus(line: number, at: number) {
    requestAnimationFrame(() => {
      const field = panel.current?.querySelector<HTMLInputElement>(`input[data-line="${line}"]`);
      field?.focus();
      field?.setSelectionRange(at, at);
    });
  }

  function change(next: string[]) {
    if (source) {
      props.onChange(sections.with(sourceIndex, { ...source, lines: next }), active);
    }
  }

  function insert(symbol: string) {
    const { line, at } = cursor.current;
    const index = Math.min(line, rows.length - 1);
    const row = rows[index];
    if (row) {
      change(lines.toSpliced(row.index, 1, placeChord({ line: row.line, at, symbol })));
      focus(index, at);
    }
  }

  function merge(index: number) {
    const before = rows[index];
    const after = rows[index + 1];
    if (!before || !after || before.index + 1 !== after.index) {
      return;
    }
    change(lines.toSpliced(before.index, 2, before.line + after.line));
    focus(index, lyrics(before.line).length);
  }

  return (
    <>
      <ChordBar
        chords={source ? chords : []}
        onInsert={insert}
        onUndo={props.onUndo}
        onRedo={props.onRedo}
      />
      <div className="mt-4 rounded-lg border border-primary px-3 pt-1.5 pb-3">
        <SectionActions {...props} />
        <div ref={panel} className="mt-2 grid min-w-0 content-start gap-3">
          {section.repeatOf !== undefined && (
            <p className="px-1 text-body-sm text-subtle-foreground">
              {t(source ? 'linked_chorus' : 'missing_chorus')}
            </p>
          )}
          {source &&
            rows.map((row, index) => (
              <div className="grid min-w-0 gap-1" key={index}>
                <Cues values={row.cues} />
                <LyricLine
                  index={index}
                  line={row.line}
                  chords={chords}
                  onCursor={(at) => {
                    cursor.current = { line: index, at };
                  }}
                  onChange={(value) => {
                    change(lines.toSpliced(row.index, 1, value));
                  }}
                  onSplit={(inserted, caret) => {
                    change(lines.toSpliced(row.index, 1, ...inserted));
                    focus(index + inserted.length - 1, caret);
                  }}
                  onMerge={(direction) => {
                    merge(direction === -1 ? index - 1 : index);
                  }}
                  onUndo={props.onUndo}
                  onRedo={props.onRedo}
                  onImport={props.onImport}
                />
              </div>
            ))}
          <Cues values={cues} />
        </div>
        {source && (
          <p className="mt-5 flex items-center gap-1.5 px-1 text-body-sm text-subtle-foreground italic">
            <LightbulbIcon className="size-4 shrink-0 text-heading" aria-hidden="true" />
            {t('place_chord_hint')}
          </p>
        )}
      </div>
      <AddSections {...props} />
    </>
  );
}
