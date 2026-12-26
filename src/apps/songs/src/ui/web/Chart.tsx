import { Avatar, AvatarFallback, AvatarImage } from '@sundae/design-system/components/avatar';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { cn } from '@sundae/design-system/lib/utils';
import morning from '@sundae/first-light/morning.svg';
import peace from '@sundae/first-light/peace.svg';
import river from '@sundae/first-light/river.svg';
import { MusicIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import {
  chartSections,
  keys,
  lyrics,
  plainText,
  syllables,
  shapesFor,
  transposeChart,
} from '../../Chart';
import type { Key } from '../../Chart';
import { comment } from '../../ChordPro';
import type { Song } from '../../contracts';

function imageUrl(image: string | { src: string }) {
  return typeof image === 'string' ? image : image.src;
}

const artwork = new Map([
  ['morning', imageUrl(morning)],
  ['river', imageUrl(river)],
  ['peace', imageUrl(peace)],
]);

export function Cover(props: {
  id: string;
  large?: boolean;
  illustrated?: boolean;
  small?: boolean;
}) {
  const src = artwork.get(props.id) ?? (props.illustrated ? imageUrl(morning) : undefined);
  return (
    <Avatar
      className={cn(
        'size-11 rounded-sm bg-sheet',
        props.large && 'size-16 rounded-md @lg:size-20',
        props.small && 'size-8',
      )}
    >
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className="bg-accent text-primary">
        <MusicIcon aria-hidden="true" />
      </AvatarFallback>
    </Avatar>
  );
}

export function KeySelect(props: {
  label: string;
  value: Key;
  allModes?: boolean;
  onChange: (value: Key) => void;
}) {
  return (
    <NativeSelect
      aria-label={props.label}
      value={props.value}
      onChange={(event) => {
        const key = keys.find((note) => note === event.target.value);
        if (key) {
          props.onChange(key);
        }
      }}
    >
      {keys
        .filter((key) => props.allModes === true || key.endsWith('m') === props.value.endsWith('m'))
        .map((key) => (
          <NativeSelectOption key={key}>{key}</NativeSelectOption>
        ))}
    </NativeSelect>
  );
}

export function useSectionLabels() {
  const t = useTranslations('Songs');
  return {
    verse: t('verse_heading'),
    chorus: t('chorus'),
    bridge: t('bridge'),
  };
}

export function useChartSections(chart: string, sequence?: number[]) {
  const sections = chartSections(chart, useSectionLabels());
  return (
    sequence?.flatMap((index, position) => {
      const part = sections[index];
      return part ? [{ ...part, position }] : [];
    }) ?? sections
  );
}

function ChartLine(props: { line: string; chords: boolean }) {
  const cue = comment(props.line);
  if (cue !== undefined) {
    return <p className="text-body-sm font-medium italic">{cue}</p>;
  }
  const line = plainText(props.line);
  const words = lyrics(line);
  const hasLyrics = Boolean(words.trim());
  if (!props.chords || words === line) {
    return hasLyrics ? <p className="whitespace-pre-wrap">{words}</p> : null;
  }

  return (
    <p className="whitespace-pre-wrap">
      <span className="sr-only">{line}</span>
      <span aria-hidden="true">
        {Array.from(line.matchAll(/\s+|\S+/gu), (match) => {
          const [word] = match;
          if (!word.trim()) {
            return word;
          }
          return (
            <span
              key={match.index}
              className="inline-flex max-w-full flex-wrap items-end align-bottom"
            >
              {syllables(word).map((part) => (
                <span key={part.offset} className="inline-grid max-w-full min-w-0 grid-cols-1">
                  <span className="mb-1 min-h-[1em] pe-0.5 text-[0.9em] leading-none font-bold text-primary empty:pe-0 print:text-black">
                    {part.symbol}
                  </span>
                  <span className={hasLyrics ? 'empty:min-h-[1lh]' : undefined}>{part.text}</span>
                </span>
              ))}
            </span>
          );
        })}
      </span>
    </p>
  );
}

// The native color input needs the sRGB hex equivalent of the themed marker.
export function useSectionColor(name: string) {
  const t = useTranslations('Songs');
  const title = name.toLowerCase();
  const matches = (label: string) => title.includes(label.toLowerCase());
  if (matches(t('chorus')) || matches(t('final_chorus')) || matches('chorus')) {
    return { className: 'bg-honey', hex: '#d98c35' };
  }
  if (matches(t('bridge')) || matches('bridge')) {
    return { className: 'bg-teal-500', hex: '#00bba7' };
  }
  if (matches(t('ending')) || matches('ending') || matches('outro')) {
    return { className: 'bg-rose-400', hex: '#ff637e' };
  }
  return { className: 'bg-violet-400', hex: '#a684ff' };
}

export function SectionMarker(props: { title: string; color?: string; className?: string }) {
  const color = useSectionColor(props.title);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'h-3.5 w-1 shrink-0 rounded-full print:hidden',
        color.className,
        props.className,
      )}
      style={{ backgroundColor: props.color }}
    />
  );
}

function SectionHeading(props: { title: string; color?: string; library?: boolean }) {
  const repeat = props.library ? /\s+[x×]\s*(\d+)$/iu.exec(props.title) : undefined;
  return (
    <h3 className="mb-2 flex break-after-avoid items-center gap-2 text-chart-section text-subtle-foreground uppercase print:text-black">
      {(props.color ?? props.library) && <SectionMarker title={props.title} color={props.color} />}
      {repeat ? (
        <>
          {props.title.slice(0, repeat.index)}
          <span className="rounded-xs border border-border px-1 text-caption-bold">
            ×{repeat[1]}
          </span>
        </>
      ) : (
        props.title
      )}
    </h3>
  );
}

export function Chart(props: {
  chart: string;
  chords: boolean;
  large?: boolean;
  sequence?: number[];
  section?: number;
  library?: boolean;
}) {
  const sections = useChartSections(props.chart, props.sequence);
  return (
    <div
      className={cn(
        'min-w-0 wrap-anywhere print:block print:columns-1 print:text-black',
        props.library ? 'shrink-0 gap-8 pt-4' : 'grid gap-6',
        props.section === undefined &&
          !props.large &&
          sections.length > 1 &&
          (props.library ? '@min-[30rem]:columns-2' : '@xl:grid-cols-2'),
      )}
    >
      {sections.map(
        (section) =>
          (props.section === undefined || props.section === section.position) && (
            <section
              key={section.position}
              className={cn(
                'min-w-0 print:mb-4 print:break-inside-avoid',
                props.library &&
                  'break-inside-avoid-column not-last:mb-5 not-last:border-b not-last:border-border/80 not-last:pb-5 print:border-0',
              )}
            >
              {section.title && (
                <SectionHeading
                  title={section.title}
                  color={section.color}
                  library={props.library}
                />
              )}
              <div
                className={cn(
                  'space-y-1 text-chart-lyric leading-relaxed dark:text-stage-lyric print:[&_p]:break-inside-avoid',
                  props.library && 'space-y-3 leading-snug',
                  props.library && !props.large && '@min-[30rem]:@max-[35rem]:text-base',
                  props.large && 'text-2xl leading-relaxed dark:text-4xl dark:leading-relaxed',
                )}
              >
                {section.lines.map((line, index) => (
                  // Repeated lines have no identity beyond their musical position.
                  <ChartLine key={index} line={line} chords={props.chords} />
                ))}
              </div>
            </section>
          ),
      )}
    </div>
  );
}

export function PerformanceChart(props: {
  song: Song;
  performanceKey: Key;
  capo?: number;
  chords: boolean;
  large?: boolean;
  sequence?: number[];
  section?: number;
  library?: boolean;
}) {
  const { song, performanceKey, capo = 0, ...display } = props;
  const shapes = shapesFor(performanceKey, capo);
  return <Chart {...display} chart={transposeChart(song.chart, { from: song.key, to: shapes })} />;
}
