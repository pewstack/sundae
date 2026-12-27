import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MonitorIcon,
  PauseIcon,
  PlayIcon,
  SendIcon,
  SkipForwardIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { LiveActions, LiveAudience, LiveBoard, LiveSlot, LiveTime } from '../../contracts';
import { durationLabel } from '../../Order';
import { LiveStatus, NowPlaying } from './LiveMonitor';
import { useLive } from './useLive';
import type { LiveSession } from './useLive';

type Backstage = NonNullable<LiveBoard['backstage']>;
type Controls = {
  backstage: Backstage;
  status: LiveBoard['status'];
  pending: boolean;
  send: LiveSession['send'];
};

function Confirm(props: Pick<Controls, 'send'> & { action: 'end' | 'takeover' | 'skip' }) {
  const t = useTranslations('Planner');
  const [confirm, setConfirm] = useState(false);
  const { action } = props;
  const label = { end: t('live_end'), skip: t('live_skip'), takeover: t('live_takeover') }[action];
  if (!confirm) {
    return (
      <Button
        variant={action === 'takeover' ? 'outline' : 'destructive-ghost'}
        onClick={() => {
          setConfirm(true);
        }}
      >
        {label}
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span>{action === 'takeover' ? t('live_takeover_hint') : t('live_end_hint')}</span>
      <Button
        variant="destructive"
        onClick={() => {
          void props.send({ type: action });
        }}
      >
        {label}
      </Button>
      <Button
        variant="ghost"
        onClick={() => {
          setConfirm(false);
        }}
      >
        {t('cancel_edit')}
      </Button>
    </div>
  );
}

function Progression(props: Controls) {
  const t = useTranslations('Planner');
  const { backstage, status, send } = props;
  const { index, items, canDirect, controlling, director } = backstage;
  const next = items[index + 1];
  const previous = items[index - 1];
  if (status === 'waiting') {
    return (
      canDirect &&
      items.length > 0 && (
        <Button
          onClick={() => {
            void send({ type: 'start' });
          }}
        >
          <PlayIcon />
          {t('live_start')}
        </Button>
      )
    );
  }
  if (!controlling) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span>
          {t('live_directing', { name: director?.length ? director : t('live_director') })}
        </span>
        {canDirect && <Confirm action="takeover" send={send} />}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {next && (
        <Button
          size="lg"
          onClick={() => {
            void send({ type: 'go', itemId: next.id });
          }}
        >
          {t('next_item')}
          <ChevronRightIcon />
        </Button>
      )}
      {status === 'paused' ? (
        <Button
          variant="outline"
          onClick={() => {
            void send({ type: 'resume' });
          }}
        >
          <PlayIcon />
          {t('live_resume')}
        </Button>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            void send({ type: 'pause' });
          }}
        >
          <PauseIcon />
          {t('live_pause')}
        </Button>
      )}
      {previous && (
        <Button
          variant="outline"
          onClick={() => {
            void send({ type: 'go', itemId: previous.id });
          }}
        >
          <ChevronLeftIcon />
          {t('previous_item')}
        </Button>
      )}
      {next ? (
        <Button
          variant="ghost"
          onClick={() => {
            void send({ type: 'skip' });
          }}
        >
          <SkipForwardIcon />
          {t('live_skip')}
        </Button>
      ) : (
        <Confirm action="skip" send={send} />
      )}
      <Confirm action="end" send={send} />
    </div>
  );
}

function Messages(props: Controls & { timezone: string }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const [text, setText] = useState('');
  const { controlling, messages } = props.backstage;
  const label = controlling ? t('live_send_cue') : t('live_reply');
  return (
    <section className="grid min-w-0 content-start gap-2">
      <h3 className="text-heading-3">{t('live_messages')}</h3>
      <p className="text-caption text-subtle-foreground">{t('live_private')}</p>
      <form
        className="flex gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (text.trim() && (await props.send({ type: controlling ? 'cue' : 'reply', text }))) {
            setText('');
          }
        }}
      >
        <Input
          aria-label={label}
          placeholder={label}
          maxLength={280}
          required
          value={text}
          disabled={props.pending}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <Button type="submit" aria-label={label} disabled={!text.trim() || props.pending}>
          <SendIcon />
        </Button>
      </form>
      <ol aria-live="polite" className="max-h-72 divide-y divide-border overflow-y-auto">
        {messages.toReversed().map((message, index) => (
          <li key={`${message.at}.${messages.length - index}`} className="py-2">
            <div className="flex flex-wrap items-center gap-x-2 text-caption text-subtle-foreground">
              {message.type === 'cue' && <strong className="text-primary">{t('live_cue')}</strong>}
              <strong>{message.author}</strong>
              <time>
                {format.dateTime(message.at, { timeStyle: 'medium', timeZone: props.timezone })}
              </time>
              <span>{props.backstage.items[message.item]?.title ?? t('placeholder')}</span>
            </div>
            <p>{message.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function RunList(props: Controls) {
  const t = useTranslations('Planner');
  const { backstage, send } = props;
  return (
    <ol className="min-w-0 divide-y divide-border">
      {backstage.items.map((item, index) => {
        const current = index === backstage.index;
        const title = item.title || t('placeholder');
        return (
          <li
            key={item.id}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-3 px-2 py-2 aria-current:bg-accent aria-current:text-primary"
          >
            <span className="tabular-nums">{index + 1}</span>
            <span className="min-w-0 flex-1">
              {item.section !== backstage.items[index - 1]?.section && (
                <span className="block text-caption">{t(item.section)}</span>
              )}
              <strong>{title}</strong>
              {item.result === 'skipped' && <span> · {t('skipped')}</span>}
            </span>
            <span className="tabular-nums">{durationLabel(item.duration)}</span>
            {backstage.controlling && !current && (
              <Button
                variant="outline"
                size="icon"
                aria-label={t('live_jump', { title })}
                disabled={props.pending}
                onClick={() => {
                  void send({ type: 'go', itemId: item.id });
                }}
              >
                <ChevronRightIcon />
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function DurationCells(props: { planned: number; elapsed: number }) {
  const actual = Math.floor(props.elapsed / 1000);
  const difference = actual - props.planned;
  return (
    <>
      <TableCell>{durationLabel(props.planned)}</TableCell>
      <TableCell>{durationLabel(actual)}</TableCell>
      <TableCell className={cn(difference > 0 && 'text-destructive')}>
        {difference > 0 ? '+' : difference < 0 && '−'}
        {durationLabel(Math.abs(difference))}
      </TableCell>
    </>
  );
}

function RunReview(props: { backstage: Backstage; board: LiveBoard }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { items, startedAt } = props.backstage;
  const planned = items.reduce((sum, item) => sum + item.duration, 0);
  const clock = (at: number) =>
    format.dateTime(at, {
      timeStyle: 'medium',
      dateStyle: 'medium',
      timeZone: props.board.timezone,
    });
  return (
    <section className="grid min-w-0 gap-2">
      <h3 className="text-heading-3">{t('live_review')}</h3>
      {startedAt !== undefined && (
        <p>
          {clock(startedAt)} – {clock(props.board.since)} · {props.board.timezone}
        </p>
      )}
      <Table className="tabular-nums">
        <TableHeader>
          <TableRow>
            <TableHead>{t('item_title')}</TableHead>
            <TableHead>{t('live_planned')}</TableHead>
            <TableHead>{t('live_actual')}</TableHead>
            <TableHead>{t('live_difference')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableHead scope="row">
                {item.title || t('placeholder')}
                {item.result !== 'played' && (
                  <span className="block text-caption">
                    {item.result === 'skipped' ? t('skipped') : t('live_unplayed')}
                  </span>
                )}
              </TableHead>
              <DurationCells planned={item.duration} elapsed={item.elapsed} />
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableHead scope="row">{t('live_total')}</TableHead>
            <DurationCells planned={planned} elapsed={props.board.total} />
          </TableRow>
        </TableFooter>
      </Table>
      <p className="text-caption text-subtle-foreground">{t('live_review_hint')}</p>
    </section>
  );
}

function RunStart(props: { backstage: Backstage; timezone: string }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { startedAt, orderChanged } = props.backstage;
  if (startedAt === undefined) {
    return null;
  }
  const date = format.dateTime(startedAt, {
    timeZone: props.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    <p className="text-caption text-subtle-foreground">
      {t('live_started_at', { date })}
      {orderChanged && <> · {t('live_frozen')}</>}
    </p>
  );
}

type MonitorLink = (time: LiveTime, display: LiveAudience) => string;

function LiveRoom(props: { actions: LiveActions; time: LiveSlot; monitorLink?: MonitorLink }) {
  const session = useLive(props.actions, props.time);
  const t = useTranslations('Planner');
  const { board, error } = session;
  if (!board) {
    return <LiveStatus session={session} />;
  }
  const { backstage, status } = board;
  const controls = backstage && { backstage, status, send: session.send, pending: session.pending };
  const ended = status === 'ended';
  return (
    <div className="@container/live grid min-w-0 gap-4">
      {backstage && <RunStart backstage={backstage} timezone={board.timezone} />}
      {!ended && props.monitorLink && (
        <div className="flex flex-wrap gap-2">
          {backstage && (
            <Button asChild variant="outline">
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={props.monitorLink(props.time, 'backstage')}
              >
                <MonitorIcon />
                {t('live_backstage')}
              </a>
            </Button>
          )}
          <Button asChild variant="outline">
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={props.monitorLink(props.time, 'confidence')}
            >
              <MonitorIcon />
              {t('live_confidence')}
            </a>
          </Button>
        </div>
      )}
      {error && (
        <Alert variant="warning">{error === 'conflict' ? t('live_conflict') : t('failed')}</Alert>
      )}
      <div
        className={cn(
          'grid min-w-0 items-start gap-5',
          controls && !ended && status !== 'waiting' && '@3xl/live:grid-cols-[3fr_2fr]',
        )}
      >
        <div className="grid min-w-0 gap-4 rounded-lg border border-border bg-card p-4">
          <NowPlaying board={board} now={session.now} />
          {controls && !ended && (
            <fieldset disabled={session.pending} className="min-w-0">
              <Progression key={controls.backstage.token} {...controls} />
            </fieldset>
          )}
        </div>
        {controls && !ended && status !== 'waiting' && (
          <Messages
            key={String(controls.backstage.controlling)}
            {...controls}
            timezone={board.timezone}
          />
        )}
      </div>
      {controls &&
        (ended ? (
          <RunReview backstage={controls.backstage} board={board} />
        ) : (
          <RunList {...controls} />
        ))}
    </div>
  );
}

function slotKey(slot: LiveSlot) {
  return `${slot.serviceId}.${slot.start}`;
}

export function LivePanel(props: {
  times?: LiveSlot[];
  selected?: string;
  actions?: LiveActions;
  onSelect: (id: string) => void;
  monitorLink?: MonitorLink;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const [prior, setPrior] = useState<string>();
  const { times, actions, selected } = props;
  if (!actions || !times?.length) {
    return <Alert>{t('live_inactive')}</Alert>;
  }
  const current = selected
    ? times.find((slot) => !slot.previous && slot.serviceId === selected)
    : times[0];
  const time = prior ? times.find((slot) => slotKey(slot) === prior) : current;
  return (
    <div className="grid min-w-0 gap-3 py-2">
      <Field label={t('live_service')} className="w-fit max-w-full">
        <NativeSelect
          value={time ? slotKey(time) : ''}
          onChange={(event) => {
            const next = times.find((slot) => slotKey(slot) === event.target.value);
            if (next) {
              setPrior(next.previous ? slotKey(next) : undefined);
              if (!next.previous) {
                props.onSelect(next.serviceId);
              }
            }
          }}
        >
          {!time && (
            <NativeSelectOption value="" disabled>
              —
            </NativeSelectOption>
          )}
          {times.map((slot) => (
            <NativeSelectOption key={slotKey(slot)} value={slotKey(slot)}>
              {[
                slot.previous && t('live_review'),
                format.dateTime(slot.start, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: slot.timezone,
                }),
                slot.timezone,
                slot.label,
              ]
                .filter(Boolean)
                .join(' · ')}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {time ? (
        <LiveRoom
          key={slotKey(time)}
          actions={actions}
          time={time}
          monitorLink={props.monitorLink}
        />
      ) : (
        <Alert variant="warning">{t('live_unavailable')}</Alert>
      )}
    </div>
  );
}
