import { Avatar, AvatarFallback, AvatarImage } from '@sundae/design-system/components/avatar';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { cn } from '@sundae/design-system/lib/utils';
import morning from '@sundae/first-light/morning.svg';
import peace from '@sundae/first-light/peace.svg';
import river from '@sundae/first-light/river.svg';
import { MusicIcon } from 'lucide-react';
import { chartSections, keys, lyrics, syllables } from '../../Chart';
import type { Key } from '../../Chart';

function imageUrl(image: string | { src: string }) {
  return typeof image === 'string' ? image : image.src;
}

const artwork = new Map([
  ['morning', imageUrl(morning)],
  ['river', imageUrl(river)],
  ['peace', imageUrl(peace)],
]);

export function Cover(props: { id: string; large?: boolean }) {
  const src = artwork.get(props.id);
  return (
    <Avatar className={cn('size-11 rounded-sm', props.large && 'size-16 rounded-md @lg:size-20')}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className="bg-app-songs/10 text-app-songs dark:text-on-dark">
        <MusicIcon aria-hidden="true" />
      </AvatarFallback>
    </Avatar>
  );
}

export function KeySelect(props: { label: string; value: Key; onChange: (value: Key) => void }) {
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
      {keys.map((key) => (
        <NativeSelectOption key={key}>{key}</NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

function ChordLine(props: { line: string }) {
  return (
    <p className="whitespace-pre-wrap">
      {Array.from(props.line.matchAll(/\s+|\S+/gu), (match) => {
        const [word] = match;
        if (!word.trim()) {
          return word;
        }
        return (
          <span key={match.index} className="inline-block max-w-full">
            {syllables(word).map((part) => (
              <span key={part.offset} className="inline-grid max-w-full align-bottom">
                <span className="mb-1 min-h-[1em] pe-0.5 text-chart-chord text-primary empty:pe-0 dark:text-stage-chord print:text-chart-chord print:text-black">
                  {part.symbol}
                </span>
                <span className="min-h-[1.4em]">{part.text}</span>
              </span>
            ))}
          </span>
        );
      })}
    </p>
  );
}

export function Chart(props: {
  chart: string;
  chords: boolean;
  large?: boolean;
  section?: number;
}) {
  const sections = chartSections(props.chart);
  return (
    <div
      className={cn(
        'grid min-w-0 gap-6 print:grid-cols-1 print:gap-4',
        props.section === undefined && sections.length > 1 && '@xl:grid-cols-2',
      )}
    >
      {sections.map(
        (section) =>
          (props.section === undefined || props.section === section.position) && (
            <section key={section.position} className="grid min-w-0 break-inside-avoid gap-2">
              {section.title && (
                <h3 className="text-chart-section text-subtle-foreground uppercase print:text-black">
                  {section.title}
                </h3>
              )}
              <div
                className={cn(
                  'grid min-w-0 gap-1 text-chart-lyric leading-relaxed dark:text-stage-lyric print:text-chart-lyric',
                  props.large && 'dark:text-4xl dark:leading-relaxed',
                )}
              >
                {section.lines.map((line, index) =>
                  // Section lines can repeat and have no identity beyond their musical position.
                  props.chords ? (
                    <ChordLine key={index} line={line} />
                  ) : (
                    <p key={index}>{lyrics(line)}</p>
                  ),
                )}
              </div>
            </section>
          ),
      )}
    </div>
  );
}
