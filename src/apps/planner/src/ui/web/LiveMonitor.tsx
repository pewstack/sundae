import { Button } from '@sundae/design-system/components/button';
import { cn } from '@sundae/design-system/lib/utils';
import { MaximizeIcon, MinimizeIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { LiveActions, LiveAudience, LiveBoard, LiveTime } from '../../contracts';
import { liveClock } from '../../Live';
import { durationLabel } from '../../Order';
import { useLive } from './useLive';
import type { LiveSession } from './useLive';

export function LiveStatus(props: { session: LiveSession }) {
  const t = useTranslations('Planner');
  const { status, refresh } = props.session;
  return (
    <output className="flex flex-wrap items-center gap-3">
      {status === 'connecting' && t('live_connecting')}
      {status === 'disconnected' && t('disconnected')}
      {status === 'unavailable' && t('live_unavailable')}
      {status !== 'connecting' && (
        <Button variant="outline" onClick={refresh}>
          {t('refresh')}
        </Button>
      )}
    </output>
  );
}

function useRunLabel(status: LiveBoard['status']) {
  const t = useTranslations('Planner');
  return {
    waiting: t('live_waiting'),
    running: t('live_running'),
    paused: t('live_paused'),
    ended: t('live_ended'),
  }[status];
}

function Clock(props: { board: LiveBoard; now: number; monitor?: boolean }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { board, now, monitor } = props;
  const { remaining, total, elapsed, finish } = liveClock(board, now);
  const overtime = remaining < 0;
  const active = board.status !== 'waiting';
  const timeZone = board.timezone;
  const sameDate =
    format.dateTime(now, { timeZone, dateStyle: 'short' }) ===
    format.dateTime(finish, { timeZone, dateStyle: 'short' });
  return (
    <div
      className={cn(
        'grid min-w-0 content-start gap-2 tabular-nums',
        monitor && 'lg:landscape:col-start-2 lg:landscape:row-span-2 lg:landscape:row-start-2',
      )}
    >
      <div>
        <span>{overtime ? t('live_overtime') : t('live_remaining')}</span>
        <div
          className={cn(
            'text-5xl leading-none font-semibold tracking-tight',
            monitor && 'text-[clamp(3rem,13vmin,16rem)]',
            overtime && (monitor ? 'text-red-300' : 'text-destructive'),
          )}
        >
          {overtime && '+'}
          {durationLabel(Math.abs(remaining))}
        </div>
      </div>
      {active && (
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <span>
            {t('live_elapsed')} <strong>{durationLabel(elapsed)}</strong>
          </span>
          <span>
            {t('live_total')} <strong>{durationLabel(total)}</strong>
          </span>
          <span>
            {t('live_finish')}{' '}
            <strong>
              {format.dateTime(finish, {
                timeZone,
                hourCycle: 'h23',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                month: sameDate ? undefined : 'short',
                day: sameDate ? undefined : 'numeric',
              })}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}

function Cues(props: { cues?: string[] }) {
  return props.cues?.length ? <p>{props.cues.join(' · ')}</p> : null;
}

export function NowPlaying(props: { board: LiveBoard; now: number; monitor?: boolean }) {
  const t = useTranslations('Planner');
  const { board, monitor } = props;
  const label = useRunLabel(board.status);
  const { backstage } = board;
  const latest = backstage?.activeCue;
  if (board.status === 'ended' || board.current === undefined) {
    return (
      <h2 className={cn('text-heading-2', monitor && 'text-[7vmin]')}>
        {board.status === 'ended' ? label : t('live_empty')}
      </h2>
    );
  }
  return (
    <div
      className={cn(
        'grid min-w-0 content-center gap-4 wrap-anywhere',
        monitor &&
          'gap-[3vmin] text-[clamp(1rem,3vmin,4rem)] leading-tight lg:landscape:grid-cols-2',
      )}
    >
      <div className="col-span-full flex flex-wrap items-center gap-x-3">
        <span className="flex items-center gap-2 font-semibold">
          <span
            aria-hidden="true"
            className={cn(
              'size-2.5 rounded-full bg-current',
              board.status === 'running' && (monitor ? 'bg-green-400' : 'bg-success'),
            )}
          />
          {label}
        </span>
        {backstage && (
          <span>
            {t('item_position', { current: backstage.index + 1, total: backstage.items.length })}
          </span>
        )}
      </div>
      <div aria-live="polite">
        <h2
          className={cn(
            'text-heading-1',
            monitor && 'text-[clamp(2rem,6.5vmin,9rem)] leading-tight font-bold',
          )}
        >
          {board.current || t('placeholder')}
        </h2>
        <Cues cues={backstage?.cues} />
      </div>
      <Clock {...props} />
      {board.next !== undefined && (
        <div className="border-t border-current/25 pt-3">
          <span className="opacity-80">{t('next_item')}</span>
          <h3
            className={cn(
              'text-heading-3',
              monitor && 'text-[clamp(1.5rem,5vmin,7rem)] leading-tight font-semibold',
            )}
          >
            {board.next || t('placeholder')}
          </h3>
          <Cues cues={backstage?.nextCues} />
        </div>
      )}
      {latest && (
        <output
          className={cn(
            'rounded-md bg-warning-soft p-3 font-semibold text-warning',
            monitor && 'col-span-full bg-amber-300 text-black',
          )}
        >
          {t('live_cue')} · {latest}
        </output>
      )}
    </div>
  );
}

function FullScreen() {
  const t = useTranslations('Planner');
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  function update() {
    setFull(Boolean(document.fullscreenElement));
  }
  function listen(element: HTMLButtonElement) {
    element.hidden = !document.fullscreenEnabled;
    document.addEventListener('fullscreenchange', update);
    return () => {
      document.removeEventListener('fullscreenchange', update);
    };
  }
  const label = full ? t('live_exit') : t('live_fullscreen');
  return (
    <Button
      ref={listen}
      variant="stage"
      className="print:hidden"
      onClick={async () => {
        try {
          await (document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen());
        } catch {
          setFailed(true);
        }
      }}
    >
      {full ? <MinimizeIcon /> : <MaximizeIcon />}
      {failed ? t('live_window') : label}
    </Button>
  );
}

export function LiveMonitor(props: {
  actions: LiveActions;
  time: LiveTime;
  display: LiveAudience;
}) {
  const session = useLive(props.actions, props.time);
  const t = useTranslations('Planner');
  const format = useFormatter();
  const backstage = props.display === 'backstage';
  const board =
    !backstage && session.board ? { ...session.board, backstage: undefined } : session.board;
  const last = board?.backstage?.messages.at(-1);
  return (
    <main
      data-private=""
      className="flex min-h-dvh flex-col gap-5 bg-black p-[4vmin] text-white print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong className="text-[clamp(1rem,2.4vmin,3rem)]">
          {backstage ? t('live_backstage') : t('live_confidence')}
          {board && (
            <>
              {' '}
              ·{' '}
              {format.dateTime(props.time.start, {
                timeZone: board.timezone,
                timeStyle: 'short',
                dateStyle: 'medium',
              })}
            </>
          )}
        </strong>
        <FullScreen />
      </div>
      <div className="grid flex-1 content-center">
        {board ? (
          <NowPlaying monitor board={board} now={session.now} />
        ) : (
          <LiveStatus session={session} />
        )}
      </div>
      {last?.type === 'reply' &&
        last.item === board?.backstage?.index &&
        board.status !== 'ended' && (
          <p className="text-[clamp(1rem,3vmin,4rem)] wrap-anywhere">
            <strong>{last.author} · </strong>
            {last.text}
          </p>
        )}
    </main>
  );
}
