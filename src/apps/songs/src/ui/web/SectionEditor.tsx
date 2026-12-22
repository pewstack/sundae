import { Button } from '@sundae/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import { LightbulbIcon, PlusIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { lyrics } from '../../Chart';
import type { Key } from '../../Chart';
import { createSection, lyricRows } from '../../ChartStructure';
import { palette, placeChord, replaceLyrics } from '../../Composition';
import { HistoryButtons } from './ChartEditor';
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
      <HistoryButtons onUndo={props.onUndo} onRedo={props.onRedo} />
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
  const column = useRef<number | undefined>(undefined);
  const generation = useRef(0);
  const [selected, setSelected] = useState(false);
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
  const selection = selected ? rows.map((row) => lyrics(row.line)).join('\n') : undefined;

  function fieldAt(line: number) {
    return panel.current?.querySelector<HTMLInputElement>(`input[data-line="${line}"]`);
  }

  function moveTo(line: number, at: number) {
    const field = fieldAt(line);
    if (field) {
      const offset = Math.min(at, field.value.length);
      const caret = field.value.slice(0, offset).isWellFormed() ? offset : offset + 1;
      field.focus();
      field.setSelectionRange(caret, caret);
    }
  }

  function focus(line: number, at: number) {
    const expected = generation.current;
    requestAnimationFrame(() => {
      // Skip a stale caret restore once a later edit (e.g. typing) has moved on.
      if (generation.current === expected) {
        moveTo(line, at);
      }
    });
  }

  function reset() {
    column.current = undefined;
    setSelected(false);
  }

  function change(next: string[]) {
    generation.current += 1;
    reset();
    if (source) {
      // An empty, unmarked verse would otherwise disappear before the next section.
      const sectionStart =
        !source.start && !next[0]?.trim() ? createSection('verse', source.title) : undefined;
      const updated = { ...source, ...sectionStart, lines: next };
      props.onChange(sections.with(sourceIndex, updated), active);
    }
  }

  function replace(index: number, inserted: string[]) {
    change(selected ? replaceLyrics(lines, inserted) : lines.toSpliced(index, 1, ...inserted));
  }

  function navigate(event: React.KeyboardEvent<HTMLInputElement>, index: number) {
    const { key, currentTarget: field } = event;
    const shortcut = event.ctrlKey || event.metaKey;
    if (shortcut && !event.altKey && !event.shiftKey && key.toLowerCase() === 'a') {
      event.preventDefault();
      const first = fieldAt(0);
      first?.focus();
      first?.select();
      setSelected(rows.length > 1);
      return;
    }
    if (shortcut || event.altKey || event.shiftKey) {
      column.current = undefined;
      return;
    }
    const toStart = ['ArrowLeft', 'ArrowUp', 'Home', 'Escape'].includes(key);
    const toEnd = ['ArrowRight', 'ArrowDown', 'End'].includes(key);
    if (selected && (toStart || toEnd)) {
      event.preventDefault();
      reset();
      if (toEnd) {
        moveTo(rows.length - 1, Infinity);
      } else {
        moveTo(0, 0);
      }
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault();
      const preferred = column.current ?? field.selectionStart ?? 0;
      moveTo(index + (key === 'ArrowUp' ? -1 : 1), preferred);
      // Restore the preferred column after blur, even when a short row clamped it.
      column.current = preferred;
    } else {
      column.current = undefined;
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
                  selection={selection}
                  onReset={reset}
                  onNavigate={(event) => {
                    navigate(event, index);
                  }}
                  onCursor={(at) => {
                    cursor.current = { line: index, at };
                  }}
                  onChange={(value) => {
                    replace(row.index, [value]);
                  }}
                  onSplit={(inserted, caret) => {
                    replace(row.index, inserted);
                    focus((selected ? 0 : index) + lyricRows(inserted).rows.length - 1, caret);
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
