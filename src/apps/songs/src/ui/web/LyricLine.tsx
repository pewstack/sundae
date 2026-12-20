import { Button } from '@sundae/design-system/components/button';
import { Input } from '@sundae/design-system/components/input';
import { Popover, PopoverAnchor, PopoverContent } from '@sundae/design-system/components/popover';
import { cn } from '@sundae/design-system/lib/utils';
import { CheckIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { isChord, lyrics } from '../../Chart';
import { changeLyric, pasteLines, placeChord, readLine } from '../../Composition';

export function ChordPicker(props: {
  chords: string[];
  initial?: string;
  onChoose: (symbol: string) => void;
}) {
  const t = useTranslations('Songs');
  const [value, setValue] = useState(props.initial ?? '');
  const symbol = value.trim();
  return (
    <>
      <div className="flex items-center gap-2">
        <Input
          aria-label={t('chord')}
          placeholder={t('chord')}
          value={value}
          maxLength={48}
          onFocus={(event) => {
            event.target.select();
          }}
          onChange={(event) => {
            setValue(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (isChord(symbol)) {
                props.onChoose(symbol);
              }
            }
          }}
        />
        <Button
          size="icon"
          aria-label={t('insert_chord')}
          disabled={!isChord(symbol)}
          onClick={() => {
            props.onChoose(symbol);
          }}
        >
          <CheckIcon aria-hidden="true" />
        </Button>
        {props.initial && (
          <Button
            size="icon"
            variant="destructive-ghost"
            aria-label={t('remove_chord')}
            onClick={() => {
              props.onChoose('');
            }}
          >
            <Trash2Icon aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        {props.chords.map((name) => (
          <Button
            key={name}
            variant="outline"
            onClick={() => {
              props.onChoose(name);
            }}
          >
            {name}
          </Button>
        ))}
      </div>
    </>
  );
}

let measure: CanvasRenderingContext2D | null;
function nearest(input: HTMLInputElement, clientX: number) {
  measure ??= document.createElement('canvas').getContext('2d');
  const context = measure;
  if (!context) {
    return 0;
  }
  context.font = getComputedStyle(input).font;
  const x = clientX - input.getBoundingClientRect().left + input.scrollLeft;
  const width = (index: number) => context.measureText(input.value.slice(0, index)).width;
  let left = 0;
  let right = input.value.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if ((width(mid) + width(mid + 1)) / 2 < x) {
      left = mid + 1;
    } else {
      right = mid;
    }
  }
  return input.value.slice(0, left).isWellFormed() ? left : left + 1;
}

type RowProps = {
  index: number;
  line: string;
  chords: string[];
  onUndo?: () => void;
  onRedo?: () => void;
  onCursor: (at: number) => void;
  onChange: (line: string) => void;
  onSplit: (lines: string[], caret: number) => void;
  onMerge: (direction: -1 | 1) => void;
  onImport?: (chart: string) => void;
};

function ChordLane(props: RowProps & { input: React.RefObject<HTMLInputElement | null> }) {
  const t = useTranslations('Songs');
  const { text, notes } = readLine(props.line);
  const [marker, setMarker] = useState<number>();
  const [editing, setEditing] = useState<{ at: number; index?: number }>();
  const number = props.index + 1;
  const at = editing?.at ?? marker ?? 0;
  const visible = marker !== undefined && !editing;
  const initial = editing?.index === undefined ? undefined : notes[editing.index]?.symbol;
  function point(event: React.MouseEvent) {
    return props.input.current ? nearest(props.input.current, event.clientX) : 0;
  }
  function choose(symbol: string) {
    props.onChange(placeChord({ line: props.line, at, symbol, index: editing?.index }));
    setEditing(undefined);
  }
  return (
    <Popover
      open={Boolean(editing)}
      onOpenChange={(open) => {
        if (!open) {
          setEditing(undefined);
        }
      }}
    >
      <div
        className={cn(
          'relative h-[calc(0.9em+0.25rem)] rounded-sm pointer-coarse:h-8',
          (visible || editing) && 'bg-player/80',
        )}
      >
        <button
          type="button"
          className="absolute inset-0 w-full cursor-pointer rounded-md"
          aria-label={t('chord_position', { number })}
          onPointerMove={(event) => {
            if (event.pointerType !== 'touch' && !editing) {
              setMarker(point(event));
            }
          }}
          onPointerLeave={() => {
            setMarker(undefined);
          }}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible')) {
              setMarker(0);
            }
          }}
          onBlur={() => {
            setMarker(undefined);
          }}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
              return;
            }
            event.preventDefault();
            const direction = event.key === 'ArrowLeft' ? -1 : 1;
            let next = at + direction;
            if (!text.slice(0, next).isWellFormed()) {
              next += direction;
            }
            const edge = event.key === 'Home' ? 0 : text.length;
            setMarker(
              event.key.startsWith('Arrow') ? Math.min(text.length, Math.max(0, next)) : edge,
            );
          }}
          onClick={(event) => {
            const offset = event.detail ? point(event) : at;
            const index = notes.findIndex((note) => note.at === offset);
            setEditing({ at: offset, index: index === -1 ? undefined : index });
          }}
        />
        <div className="pointer-events-none relative mx-1 flex h-full whitespace-pre">
          <span aria-hidden="true" className="invisible">
            {text.slice(0, notes[0]?.at)}
          </span>
          {notes.map((note, index) => (
            <span className="grid shrink-0" key={index}>
              <span aria-hidden="true" className="invisible col-start-1 row-start-1 leading-none">
                {text.slice(note.at, notes[index + 1]?.at)}
              </span>
              <button
                type="button"
                className="pointer-events-auto col-start-1 row-start-1 -ms-0.5 h-full cursor-pointer justify-self-start rounded-sm px-0.5 text-[0.9em] leading-none font-bold text-primary hover:bg-accent focus-visible:bg-accent"
                aria-label={t('edit_chord', { chord: note.symbol, number })}
                onClick={() => {
                  setEditing({ at: note.at, index });
                }}
              >
                {note.symbol}
              </button>
            </span>
          ))}
          <span className="absolute inset-0 flex items-center overflow-hidden" aria-hidden="true">
            <span className="invisible shrink-0">{text.slice(0, at)}</span>
            <PopoverAnchor asChild>
              <span className="relative flex size-[1.12em] shrink-0 items-center justify-center">
                {visible && (
                  <span className="flex size-full items-center justify-center rounded-full bg-primary/15 text-primary">
                    <PlusIcon className="size-3.5" />
                  </span>
                )}
              </span>
            </PopoverAnchor>
            {visible && (
              <span className="ms-1.5 rounded-xs border border-border bg-popover px-1.5 text-caption-bold text-popover-foreground shadow-xs">
                {t('add_chord')}
              </span>
            )}
          </span>
        </div>
      </div>
      {editing && (
        <PopoverContent
          data-private=""
          aria-label={t('chord')}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            props.input.current?.focus({ preventScroll: true });
            props.input.current?.setSelectionRange(at, at);
          }}
        >
          <ChordPicker initial={initial} chords={props.chords} onChoose={choose} />
        </PopoverContent>
      )}
    </Popover>
  );
}

export function LyricLine(props: RowProps) {
  const t = useTranslations('Songs');
  const input = useRef<HTMLInputElement>(null);
  const text = lyrics(props.line);

  function insert(value: string) {
    const target = input.current;
    if (!target) {
      return;
    }
    const { inserted, caret } = pasteLines({
      line: props.line,
      start: target.selectionStart ?? 0,
      end: target.selectionEnd ?? 0,
      paste: value,
    });
    props.onSplit(inserted, caret);
  }
  return (
    <div className="min-w-0 [scrollbar-width:thin] overflow-x-auto text-chart-lyric leading-snug @min-[30rem]/score:@max-[35rem]/score:text-base">
      <div className="w-max min-w-full">
        <ChordLane {...props} input={input} />
        <div className="relative mx-1">
          <span aria-hidden="true" className="invisible block pe-[1.5em] whitespace-pre">
            {text || '\u00A0'}
          </span>
          <input
            ref={input}
            data-line={props.index}
            className="absolute inset-0 w-full min-w-0 rounded-none bg-transparent p-0 text-foreground outline-none placeholder:text-muted-foreground/65 focus-visible:ring-0"
            aria-label={t('lyric_line', { number: props.index + 1 })}
            placeholder={t('type_lyrics')}
            value={text}
            onSelect={(event) => {
              props.onCursor(event.currentTarget.selectionStart ?? 0);
            }}
            onFocus={(event) => {
              props.onCursor(event.currentTarget.selectionStart ?? 0);
            }}
            onChange={(event) => {
              const field = event.currentTarget;
              props.onChange(
                changeLyric({
                  line: props.line,
                  value: field.value,
                  caret: field.selectionStart ?? 0,
                }),
              );
            }}
            onPaste={(event) => {
              const value = event.clipboardData.getData('text/plain');
              if (!value) {
                return;
              }
              event.preventDefault();
              if (props.onImport && !props.line && /^(?:# |\{[^}]+\})/mu.test(value)) {
                props.onImport(value);
              } else {
                insert(value);
              }
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) {
                return;
              }
              const field = event.currentTarget;
              if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                const restore = event.shiftKey ? props.onRedo : props.onUndo;
                restore?.();
              } else if (event.key === 'Enter') {
                event.preventDefault();
                insert('\n');
              } else if (field.selectionStart === field.selectionEnd) {
                if (event.key === 'Backspace' && field.selectionStart === 0 && props.index) {
                  event.preventDefault();
                  props.onMerge(-1);
                }
                if (event.key === 'Delete' && field.selectionEnd === text.length) {
                  event.preventDefault();
                  props.onMerge(1);
                }
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
