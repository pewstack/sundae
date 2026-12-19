import { Fragment } from 'react';
import { sectionsOf, transposeChord } from './Model';
import type { View } from './Model';

type ChartProps = {
  source: string;
  from: string;
  to?: string;
  view?: View;
  size?: number;
  spacing?: number;
  section?: number;
  notes?: Record<string, string>;
  onNote?: (section: string) => React.ReactNode;
};

function Line(props: ChartProps & { line: string }) {
  const cue = props.line.match(/^\{(?:comment|c):\s*(.+)\}/u);
  if (cue) {
    return <p className="text-label text-subtle-foreground italic print:text-black">{cue[1]}</p>;
  }
  const words = props.line.match(/(?:\[[^\]]*\]|[^\s[])+/gu) ?? [];
  return (
    <p className="break-inside-avoid">
      {words.map((word, index) => (
        <Fragment key={index}>
          {index > 0 && ' '}
          <span className="inline-block max-w-full align-bottom">
            {word.split(/(?=\[)/u).map((token, position) => {
              const match = token.match(/^\[([^\]]+)\](.*)$/u);
              const lyric = match?.[2] ?? token;
              if (props.view === 'lyrics') {
                return lyric;
              }
              if (!match?.[1]) {
                return props.view === 'chords' ? null : lyric;
              }
              return (
                <span key={position} className="inline-grid max-w-full gap-0.5 align-bottom">
                  <span className="text-[0.91em] leading-tight font-bold text-primary print:text-black">
                    {transposeChord(match[1], props.from, props.to ?? props.from).replaceAll(
                      '#',
                      '♯',
                    )}
                  </span>
                  {props.view !== 'chords' && <span>{lyric || '\u00A0'}</span>}
                </span>
              );
            })}
          </span>
        </Fragment>
      ))}
    </p>
  );
}

export function Chart(props: ChartProps) {
  const sections = sectionsOf(props.source);
  return (
    <div
      className="space-y-6 wrap-anywhere print:space-y-4 print:text-black"
      style={{ fontSize: props.size ?? 17, lineHeight: props.spacing ?? 1.35 }}
    >
      {sections.map((section, index) =>
        props.section === undefined || props.section === index ? (
          <section key={index} className="break-inside-avoid space-y-[0.45em]">
            {section.name && (
              <div className="flex break-after-avoid items-center gap-2">
                <h2 className="text-chart-section text-subtle-foreground uppercase print:text-black">
                  {section.name}
                </h2>
                {props.onNote?.(section.name)}
              </div>
            )}
            {props.notes?.[section.name] && (
              <p className="w-fit rounded-xs bg-warning-soft px-2 py-1 text-[0.85em] text-warning print:hidden">
                {props.notes[section.name]}
              </p>
            )}
            {section.lines.map((line, i) => (
              <Line {...props} key={i} line={line} />
            ))}
          </section>
        ) : null,
      )}
    </div>
  );
}
