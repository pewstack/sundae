import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { CalendarCheckIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  AutomaticAction,
  AutomaticInput,
  AutomaticReview,
  AutomaticSelection,
  PlannerResult,
  Position,
} from '../../contracts';
import { slotClock } from '../../Schedule';

type Props = {
  action: AutomaticAction;
  openingsOnly?: boolean;
  roles: Pick<Position, 'teamId' | 'group'>[];
  plans: (AutomaticSelection['plans'][number] & { date: string; title: string })[];
};
type Preview = { input: AutomaticSelection; review: AutomaticReview };
type Choice = AutomaticSelection['choices'][number];

function SuggestedSeat(props: {
  seat: AutomaticReview['seats'][number];
  onChoose: (choice: Choice) => void;
}) {
  const t = useTranslations('Planner');
  const { seat } = props;
  const person = seat.candidates.find((row) => row.userId === seat.selected);
  const title = [seat.date, seat.title, seat.team, seat.name, seat.seat]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="grid min-w-0 gap-1 py-3">
      <strong>{title}</strong>
      <span className="text-caption text-subtle-foreground">
        {seat.times.map((slot) => `${t(slot.kind)} ${slotClock(slot, seat.date)}`).join(' · ')} ·{' '}
        {seat.timezone}
      </span>
      {seat.candidates.length > 0 && (
        <NativeSelect
          aria-label={t('volunteer_for', { name: title })}
          value={seat.selected ?? ''}
          onChange={(event) => {
            props.onChoose({ positionId: seat.positionId, userId: event.target.value || null });
          }}
        >
          {seat.candidates.map((candidate) => (
            <NativeSelectOption key={candidate.userId} value={candidate.userId}>
              {candidate.name || t('unnamed')} · {t('auto_load', { count: candidate.workload })}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="">{t('auto_skip')}</NativeSelectOption>
        </NativeSelect>
      )}
      {person && (
        <>
          <span>{t('auto_available')}</span>
          {seat.reason && <span>{t(seat.reason)}</span>}
          {person.lastScheduled && (
            <span>
              {t('last_scheduled')} · {person.lastScheduled}
            </span>
          )}
          {person.preferences?.map((key) => (
            <Alert key={key} variant="warning">
              {t(key)}
            </Alert>
          ))}
        </>
      )}
      {seat.gap && <span className="text-warning">{t(seat.gap)}</span>}
    </li>
  );
}

function Selection(props: Props & { onReview: (input: AutomaticSelection) => void }) {
  const t = useTranslations('Planner');
  const [selected, setSelected] = useState(props.plans.slice(0, 24).map((row) => row.id));
  const [teamId, setTeamId] = useState('');
  const teams = new Map<string, string>();
  for (const role of props.roles) {
    if (role.teamId && role.group) {
      teams.set(role.teamId, role.group);
    }
  }
  const plans = props.plans
    .filter((row) => selected.includes(row.id))
    .map(({ id, version }) => ({ id, version }));
  return (
    <>
      {teams.size > 1 && (
        <Field label={t('position_group')}>
          <NativeSelect
            value={teamId}
            onChange={(event) => {
              setTeamId(event.target.value);
            }}
          >
            <NativeSelectOption value="">{t('all')}</NativeSelectOption>
            {[...teams].map(([id, name]) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      <div className="grid max-h-56 gap-2 overflow-auto p-1">
        {props.plans.map((row) => (
          <Label key={row.id} className="py-1">
            <Checkbox
              checked={selected.includes(row.id)}
              disabled={!selected.includes(row.id) && selected.length >= 24}
              onCheckedChange={(checked) => {
                setSelected(
                  checked ? [...selected, row.id] : selected.filter((id) => id !== row.id),
                );
              }}
            />
            {[row.date, row.title].filter(Boolean).join(' · ')}
          </Label>
        ))}
      </div>
      <Button
        disabled={!plans.length}
        onClick={() => {
          props.onReview({ plans, teamId: teamId || undefined, choices: [] });
        }}
      >
        {t('auto_review')}
      </Button>
    </>
  );
}

function Review(props: {
  preview: Preview;
  onChange: (input: AutomaticInput) => void;
  onBack: () => void;
}) {
  const t = useTranslations('Planner');
  const { input, review } = props.preview;
  const count = review.seats.filter((row) => row.selected).length;
  // A new choice is ranked first on the server. Keep places in the same
  // visual order so a change cannot move another selector under the pointer.
  const seats = review.seats.toSorted(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.planId.localeCompare(b.planId) ||
      a.team.localeCompare(b.team) ||
      a.name.localeCompare(b.name) ||
      a.seat - b.seat ||
      a.positionId.localeCompare(b.positionId),
  );
  return (
    <>
      <output>
        {review.seats.length
          ? t('auto_summary', { count, gaps: review.seats.length - count })
          : t('auto_empty')}
      </output>
      {review.seats.length > 0 && (
        <>
          <p>{t('auto_ranking')}</p>
          <ul className="max-h-[45dvh] divide-y divide-border overflow-auto px-1">
            {seats.map((seat) => (
              <SuggestedSeat
                key={seat.positionId}
                seat={seat}
                onChoose={(choice) => {
                  const rest = input.choices.filter((row) => row.positionId !== choice.positionId);
                  props.onChange({ ...input, type: 'review', choices: [...rest, choice] });
                }}
              />
            ))}
          </ul>
        </>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={props.onBack}>
          {t('select_plan')}
        </Button>
        <Button
          disabled={!count}
          onClick={() => {
            props.onChange({ ...input, type: 'apply', fingerprint: review.fingerprint });
          }}
        >
          {t('apply_rotation')}
        </Button>
      </DialogFooter>
    </>
  );
}

export function AutomaticDialog(props: Props) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [undo, setUndo] = useState<Extract<AutomaticInput, { type: 'undo' }>>();
  const [result, setResult] = useState<PlannerResult>();

  async function submit(input: AutomaticInput) {
    setBusy(true);
    setResult(undefined);
    const next = await props.action(input).catch(() => 'failed' as const);
    setBusy(false);
    if (typeof next === 'string') {
      setResult(next);
      setPreview(undefined);
      if (input.type === 'undo' && next !== 'failed') {
        setUndo(undefined);
      }
    } else if ('runId' in next) {
      setUndo({ ...next, type: 'undo' });
      setOpen(false);
      setPreview(undefined);
    } else if (input.type === 'review') {
      const { plans, teamId, choices } = input;
      setPreview({ input: { plans, teamId, choices }, review: next });
    }
  }

  const feedback =
    result &&
    (result === 'ok' ? (
      <output>{t('auto_undone')}</output>
    ) : (
      <Alert variant="warning">{t(result === 'conflict' ? 'schedule_changed' : result)}</Alert>
    ));
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) {
            setResult(undefined);
            setPreview(undefined);
            setOpen(value);
          }
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="outline"
            className="@max-xl/overview:size-11 @max-xl/overview:shrink-0 @max-xl/overview:p-0"
            disabled={busy}
            aria-label={t('auto_schedule')}
            title={t('auto_schedule')}
          >
            <CalendarCheckIcon aria-hidden="true" />
            <span className="@max-xl/overview:hidden">{t('auto_schedule')}</span>
          </Button>
        </DialogTrigger>
        <DialogContent data-private="" className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('auto_schedule')}</DialogTitle>
            <DialogDescription>
              {t(props.openingsOnly ? 'matrix_auto_hint' : 'auto_hint')}
            </DialogDescription>
          </DialogHeader>
          {feedback}
          <fieldset className="grid min-w-0 gap-3" disabled={busy} aria-busy={busy}>
            {preview ? (
              <Review
                preview={preview}
                onChange={submit}
                onBack={() => {
                  setPreview(undefined);
                }}
              />
            ) : (
              <Selection
                {...props}
                onReview={(input) => {
                  void submit({ ...input, type: 'review' });
                }}
              />
            )}
            <DialogClose asChild>
              <Button variant="ghost">{t('close')}</Button>
            </DialogClose>
          </fieldset>
        </DialogContent>
      </Dialog>
      {!open && feedback}
      {undo && (
        <div className="flex flex-wrap items-center gap-2">
          <output>{t('rotation_saved')}</output>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              void submit(undo);
            }}
          >
            {t('auto_undo')}
          </Button>
        </div>
      )}
    </>
  );
}
