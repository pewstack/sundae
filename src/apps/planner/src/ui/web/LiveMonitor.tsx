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

function RunStatus(props: { board: LiveBoard; monitor?: boolean }) {
  const t = useTranslations('Planner');
  const { board, monitor } = props;
  const { backstage } = board;
  const label = {
    waiting: t('live_waiting'),
    running: t('live_running'),
    paused: t('live_paused'),
    ended: t('live_ended'),
  }[board.status];
  return (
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
  );
}

function Countdown(props: { remaining: number; monitor?: boolean; backstage?: boolean }) {
  const t = useTranslations('Planner');
  const overtime = props.remaining < 0;
  return (
    <div role="timer" className="tabular-nums">
      <span>{overtime ? t('live_overtime') : t('live_remaining')}</span>
      <div
        className={cn(
          'text-5xl leading-none font-semibold tracking-tight',
          props.monitor && 'text-[clamp(3rem,13vmin,16rem)]',
          props.backstage && 'text-[min(13vmin,9vw,16rem)]',
          overtime && (props.monitor ? 'text-red-300' : 'text-destructive'),
        )}
      >
        {overtime && '+'}
        {durationLabel(Math.abs(props.remaining))}
      </div>
    </div>
  );
}

function Timing(props: { clock: ReturnType<typeof liveClock>; now: number; timeZone: string }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { now, timeZone, clock } = props;
  const { total, elapsed, finish } = clock;
  const sameDate =
    format.dateTime(now, { timeZone, dateStyle: 'short' }) ===
    format.dateTime(finish, { timeZone, dateStyle: 'short' });
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 tabular-nums">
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
  );
}

function Cues(props: { cues?: string[]; title?: string }) {
  const t = useTranslations('Planner');
  return props.cues?.length ? (
    <p>
      {props.title && <strong>{t('item_notes', { name: props.title })} · </strong>}
      {props.cues.join(' · ')}
    </p>
  ) : null;
}

function Backstage(props: {
  backstage: NonNullable<LiveBoard['backstage']>;
  board: LiveBoard;
  remaining: number;
  timing: React.ReactNode;
}) {
  const t = useTranslations('Planner');
  const { backstage, board } = props;
  const current = board.current === '' ? t('placeholder') : board.current;
  const next = board.next === '' ? t('placeholder') : board.next;
  const { activeCue, index, messages } = backstage;
  const last = messages.at(-1);
  return (
    <div className="flex min-h-0 flex-col justify-center gap-[1.5vmin] text-[clamp(1rem,3vmin,4rem)] leading-tight wrap-anywhere">
      <RunStatus board={board} monitor />
      <div className="grid shrink-0 grid-cols-[1fr_auto] items-start gap-[2vmin]">
        <div aria-live="polite" className="min-w-0">
          <h2
            key={index}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll long titles.
            tabIndex={0}
            className="max-h-[24dvh] overflow-y-auto text-[clamp(1.25rem,5.75vmin,9rem)] leading-tight font-bold"
          >
            {current}
          </h2>
        </div>
        <Countdown monitor backstage remaining={props.remaining} />
      </div>
      {activeCue && (
        <output className="shrink-0 rounded-md bg-amber-300 font-semibold text-black">
          <span
            key={activeCue}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll long instructions.
            tabIndex={0}
            className="block max-h-[18dvh] overflow-y-auto px-3 py-[1.5vmin]"
          >
            {t('live_cue')} · {activeCue}
          </span>
        </output>
      )}
      {next && (
        <div className="flex shrink-0 items-baseline gap-3">
          <span className="shrink-0 opacity-80">{t('next_item')}</span>
          <h3
            key={index}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll long titles.
            tabIndex={0}
            className="max-h-[14dvh] overflow-y-auto text-[clamp(1.125rem,4.5vmin,7rem)] leading-tight font-semibold"
          >
            {next}
          </h3>
        </div>
      )}
      <section
        key={index}
        aria-label={t('notes')}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll the production notes.
        tabIndex={0}
        className="min-h-0 space-y-[1.5vmin] overflow-y-auto border-t border-current/25 pt-[1.5vmin] empty:hidden"
      >
        {props.timing}
        {last?.type === 'reply' && last.item === index && (
          <p>
            <strong>{last.author} · </strong>
            {last.text}
          </p>
        )}
        <Cues cues={backstage.cues} title={current} />
        <Cues cues={backstage.nextCues} title={next} />
      </section>
    </div>
  );
}

export function NowPlaying(props: { board: LiveBoard; now: number; monitor?: boolean }) {
  const t = useTranslations('Planner');
  const { board, monitor } = props;
  const { backstage } = board;
  const latest = backstage?.activeCue;
  if (board.status === 'ended' || board.current === undefined) {
    return (
      <h2 className={cn('text-heading-2', monitor && 'text-[7vmin]')}>
        {board.status === 'ended' ? t('live_ended') : t('live_empty')}
      </h2>
    );
  }
  const clock = liveClock(board, props.now);
  const timing = board.status !== 'waiting' && (
    <Timing clock={clock} now={props.now} timeZone={board.timezone} />
  );
  if (monitor && backstage) {
    return (
      <Backstage board={board} backstage={backstage} remaining={clock.remaining} timing={timing} />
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
      <RunStatus board={board} monitor={monitor} />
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
      <div
        className={cn(
          'grid min-w-0 content-start gap-2',
          monitor && 'lg:landscape:col-start-2 lg:landscape:row-span-2 lg:landscape:row-start-2',
        )}
      >
        <Countdown monitor={monitor} remaining={clock.remaining} />
        {timing}
      </div>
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
        <output className="rounded-md bg-warning-soft p-3 font-semibold text-warning">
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
  return (
    <main
      data-private=""
      className={cn(
        'flex min-h-dvh flex-col gap-5 bg-black p-[4vmin] text-white print:hidden',
        backstage && 'h-dvh gap-[1.5vmin] p-[3vmin]',
      )}
    >
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3',
          backstage && 'flex-nowrap leading-tight',
        )}
      >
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
      <div className={cn('grid flex-1 content-center', backstage && 'min-h-0')}>
        {board ? (
          <NowPlaying monitor board={board} now={session.now} />
        ) : (
          <LiveStatus session={session} />
        )}
      </div>
    </main>
  );
}
