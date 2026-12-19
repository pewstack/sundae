import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Label } from '@sundae/design-system/components/label';
import { Switch } from '@sundae/design-system/components/switch';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { songs } from './ServicePlan';

export type PlayerProps = { index: number; onChange: (index: number) => void };

export function SongPlayer(props: PlayerProps & { children?: React.ReactNode }) {
  const song = songs[props.index] ?? songs[0];
  const t = useTranslations('Stories');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-player px-3 py-2 text-foreground sm:px-4 2xl:gap-x-4 2xl:px-5 2xl:py-3 print:bg-transparent print:p-0">
      <span
        aria-hidden="true"
        className="relative me-3 size-10 shrink-0 before:absolute before:inset-y-0.5 before:-end-3.5 before:aspect-square before:rounded-full before:bg-[repeating-radial-gradient(var(--color-stage-soft)_0_2px,var(--color-brand-pine)_2px_3px)] 2xl:size-12 print:hidden"
      >
        <span
          className="relative block size-full rounded-sm bg-cover"
          style={{ backgroundImage: `url("${song.art}")` }}
        />
      </span>
      <output aria-atomic="true" className="min-w-0 flex-1 basis-36">
        <span
          className="block text-caption leading-tight text-subtle-foreground print:text-black"
          data-numeric
        >
          {t('song_position', {
            current: props.index + 1,
            total: songs.length,
          })}
        </span>
        <span className="flex flex-wrap items-center gap-2 text-label leading-tight font-semibold print:text-black">
          {t(song.title)}
          <Badge className="rounded-xs bg-sheet px-1.5 py-0 text-primary print:text-black">
            {song.key}
          </Badge>
        </span>
      </output>
      <div className="ms-auto flex items-center gap-1 text-primary print:hidden">
        <Button
          size="icon"
          variant="ghost"
          className="text-primary disabled:bg-transparent [&_svg]:size-5"
          aria-label={t('previous_song')}
          disabled={props.index === 0}
          onClick={() => {
            props.onChange(props.index - 1);
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="text-primary disabled:bg-transparent [&_svg]:size-5"
          aria-label={t('next_song')}
          disabled={props.index === songs.length - 1}
          onClick={() => {
            props.onChange(props.index + 1);
          }}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
        {props.children}
      </div>
    </div>
  );
}

function Chord(props: { chord: string; children: React.ReactNode }) {
  return (
    <span className="inline-grid break-inside-avoid gap-1">
      <span className="text-stage-chord text-primary print:text-chart-chord print:text-black">
        {props.chord}
      </span>
      <span>{props.children}</span>
    </span>
  );
}

export function StageChart(props: PlayerProps) {
  const [large, setLarge] = useState(false);
  const t = useTranslations('Stories');
  const song = songs[props.index] ?? songs[0];

  return (
    <div className="grid gap-8 print:bg-white print:text-black">
      <SongPlayer {...props} />
      <Label className="w-fit text-label print:hidden">
        <Switch checked={large} onCheckedChange={setLarge} />
        {t('large_text')}
      </Label>
      {(['verse', 'chorus'] as const).map((section) => (
        <section key={section} className="grid break-inside-avoid gap-4">
          <h2 className="text-chart-section text-muted-foreground uppercase print:text-black">
            {t(section)}
          </h2>
          <p
            className={
              large
                ? 'text-heading-1 leading-relaxed print:text-chart-lyric'
                : 'text-stage-lyric print:text-chart-lyric'
            }
          >
            {t.rich(song[section], {
              one: (words) => <Chord chord={song.key}>{words}</Chord>,
              two: (words) => <Chord chord={song.second}>{words}</Chord>,
            })}
          </p>
        </section>
      ))}
    </div>
  );
}
