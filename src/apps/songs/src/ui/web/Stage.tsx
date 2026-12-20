import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Surface } from '@sundae/design-system/components/surface';
import { Switch } from '@sundae/design-system/components/switch';
import { ChevronLeftIcon, ChevronRightIcon, MonitorPlayIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { chartSections, shapesFor, transposeChart } from '../../Chart';
import type { Key } from '../../Chart';
import type { Song } from '../../Library';
import { Chart } from './Chart';

type StageProps = {
  items: { id: string; song: Song; key: Key }[];
  selected: string;
  performanceKey: Key;
  capo: number;
  chords: boolean;
  inSet: boolean;
  onSelect: (id: string) => void;
};

function StageChart(props: StageProps) {
  const t = useTranslations('Songs');
  const [large, setLarge] = useState(false);
  const [chords, setChords] = useState(props.chords);
  const [section, setSection] = useState(0);
  const [live, setLive] = useState(false);
  const [cue, setCue] = useState('');
  const [leader, setLeader] = useState(true);
  const [following, setFollowing] = useState(true);
  const [leadSection, setLeadSection] = useState(0);
  const [index, setIndex] = useState(props.items.findIndex((item) => item.id === props.selected));
  const item = props.items[index];
  if (!item) {
    return null;
  }
  const key = item.id === props.selected ? props.performanceKey : item.key;
  const shapes = shapesFor(key, props.capo);
  const sections = chartSections(item.song.chart);
  function changeSong(next: number) {
    setIndex(next);
    setSection(0);
    setLeadSection(0);
    setFollowing(true);
    setCue('');
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div>
          <DialogTitle className="text-heading-2">{item.song.title}</DialogTitle>
          <p className="text-label text-primary">{t('part', { shapes, capo: props.capo, key })}</p>
        </div>
        <DialogClose asChild>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('close')}
            onClick={() => {
              props.onSelect(item.id);
            }}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </DialogClose>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-border py-2">
        <Label>
          <Switch checked={chords} onCheckedChange={setChords} />
          {t('show_chords')}
        </Label>
        <Label>
          <Switch checked={large} onCheckedChange={setLarge} />
          {t('large')}
        </Label>
        {props.inSet && (
          <Button
            variant="outline"
            className="ms-auto"
            onClick={() => {
              setLive(!live);
              setLeader(true);
              setFollowing(true);
              setLeadSection(section);
              setCue('');
            }}
          >
            {t(live ? 'end_session' : 'start_session')}
          </Button>
        )}
      </div>
      {live && (
        <div className="grid gap-3">
          <p className="text-body-sm">{t(leader ? 'leading' : 'following')}</p>
          <div className="flex flex-wrap gap-2">
            {leader && (
              <NativeSelect
                aria-label={t('cue')}
                value={cue}
                onChange={(event) => {
                  setCue(event.target.value);
                }}
              >
                <NativeSelectOption value="">{t('cue')}</NativeSelectOption>
                {(['bridge_next', 'repeat', 'hold', 'quiet'] as const).map((value) => (
                  <NativeSelectOption key={value} value={t(value)}>
                    {t(value)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
            <Button
              variant="outline"
              onClick={() => {
                setLeader(!leader);
                setFollowing(true);
                setLeadSection(section);
              }}
            >
              {t(leader ? 'pass_lead' : 'take_lead')}
            </Button>
            {!following && (
              <Button
                onClick={() => {
                  setFollowing(true);
                  setSection(leadSection);
                }}
              >
                {t('catch_up')}
              </Button>
            )}
          </div>
          {cue && <output className="text-heading-2 text-primary">{cue}</output>}
        </div>
      )}
      {live && sections.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {sections.map((part) => (
            <Button
              key={part.position}
              variant={section === part.position ? 'default' : 'ghost'}
              aria-pressed={section === part.position}
              onClick={() => {
                setSection(part.position);
                if (leader) {
                  setLeadSection(part.position);
                } else {
                  setFollowing(part.position === leadSection);
                }
              }}
            >
              {part.title || t('section', { number: part.position + 1 })}
            </Button>
          ))}
        </div>
      )}
      <Chart
        chart={transposeChart(item.song.chart, { from: item.song.key, to: shapes })}
        chords={chords}
        large={large}
        section={live ? section : undefined}
      />
      {props.inSet && (
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <Button
            variant="outline"
            size="icon"
            aria-label={t('previous')}
            disabled={!index}
            onClick={() => {
              changeSong(index - 1);
            }}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <span className="text-label">
            {t('position', { current: index + 1, total: props.items.length })}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('next')}
            disabled={index === props.items.length - 1}
            onClick={() => {
              changeSong(index + 1);
            }}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      )}
    </>
  );
}

export function Stage(props: StageProps) {
  const t = useTranslations('Songs');
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="stage" className="min-h-11">
          <MonitorPlayIcon aria-hidden="true" />
          {t('stage')}
        </Button>
      </DialogTrigger>
      <Surface data-theme="stage" className="contents">
        <DialogContent
          aria-describedby={undefined}
          className="max-h-dvh min-h-dvh content-start rounded-none border-none bg-background p-4 sm:max-w-none sm:rounded-none sm:px-[max(2rem,calc(50vw-32rem))] sm:py-8"
        >
          <StageChart {...props} />
        </DialogContent>
      </Surface>
    </Dialog>
  );
}
