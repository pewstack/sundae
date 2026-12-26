import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Repeat2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  BatchReview,
  Overview,
  OverviewActions,
  PlannerResult,
  Rotation,
  RotationRole,
} from '../../contracts';
import { slotClock } from '../../Schedule';
import { positionGroup } from '../../Volunteers';
import { useDialogGuard } from './PlannerGuard';
import { ReviewDates } from './ReviewDates';

type Choice = RotationRole & Pick<Rotation, 'plans'>;

type Options = {
  roles: Choice[];
  overview: Overview;
  onBatch: OverviewActions['batch'];
};

function initialRule(options: Options): Rotation {
  const { period, types } = options.overview;
  const serviceTypeId = period.serviceTypeId ?? types[0]?.id ?? '';
  return {
    type: 'rotate',
    serviceTypeId,
    name: '',
    time: null,
    plans: [],
    ...options.roles[0],
    group: positionGroup(options.roles[0]?.group),
    from: period.from,
    to: period.to,
    every: 1,
    users: [],
  };
}

function rotationCandidates(team: NonNullable<Overview['team']>, rule: RotationRole) {
  const { teamId, teamPositionId, serviceTypeId } = rule;
  if (!teamPositionId) {
    const excluded = new Set(team.customExclusions?.[serviceTypeId]);
    return team.people.filter((row) => !excluded.has(row.userId));
  }
  const lineup = team.lineupTeams?.find(
    (row) => row.teamId === teamId && row.serviceTypeId === serviceTypeId,
  );
  const eligible = new Set(lineup?.roles.find((role) => role.id === teamPositionId)?.eligible);
  return team.people.filter((row) => eligible.has(row.userId));
}

function RotationFields(props: {
  roles: Choice[];
  overview: Overview;
  rule: Rotation;
  update: (rule: Rotation) => void;
}) {
  const t = useTranslations('Planner');
  const { rule, update, overview } = props;
  const { team, types } = overview;
  if (!team) {
    return null;
  }
  const index = props.roles.findIndex(
    (row) =>
      row.teamId === rule.teamId &&
      row.teamPositionId === rule.teamPositionId &&
      row.seat === rule.seat &&
      row.name === rule.name &&
      positionGroup(row.group) === positionGroup(rule.group) &&
      row.time === rule.time &&
      JSON.stringify(row.starts) === JSON.stringify(rule.starts) &&
      row.serviceTypeId === rule.serviceTypeId,
  );
  return (
    <>
      <p className="text-label text-primary">
        {overview.plans
          .filter((plan) => rule.plans.some((target) => target.id === plan.id))
          .map((plan) => [plan.date, plan.title || plan.service].join(' · '))
          .join(' / ')}
      </p>
      <Field label={t('position')}>
        <NativeSelect
          required
          value={index}
          onChange={(event) => {
            const role = props.roles[Number(event.target.value)];
            if (role) {
              update({
                type: 'rotate',
                from: rule.from,
                to: rule.to,
                every: rule.every,
                users: [],
                ...role,
                group: positionGroup(role.group),
              });
            }
          }}
        >
          {props.roles.map((row, i) => (
            <NativeSelectOption value={i} key={JSON.stringify(row)}>
              {types.find((type) => type.id === row.serviceTypeId)?.name} ·{' '}
              {positionGroup(row.group) ?? t('ungrouped')} · {row.name}
              {row.seat && ` · ${row.seat}`} ·{' '}
              {row.starts?.map((slot) => slotClock(slot)).join(', ') ??
                row.time ??
                t('all_services')}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('every_service')}>
        <Input
          type="number"
          min={1}
          max={12}
          required
          value={rule.every || ''}
          onChange={(event) => {
            update({ ...rule, every: Number(event.target.value) });
          }}
        />
      </Field>
      <fieldset className="grid gap-1">
        <legend className="text-label">{t('rotation_order')}</legend>
        {rotationCandidates(team, rule).map(({ userId, name }) => {
          const turn = rule.users.indexOf(userId);
          return (
            <Label key={userId} className="cursor-pointer py-1">
              <Checkbox
                checked={turn !== -1}
                onCheckedChange={(checked) => {
                  update({
                    ...rule,
                    users: checked
                      ? [...rule.users, userId]
                      : rule.users.filter((id) => id !== userId),
                  });
                }}
              />
              {name || t('unnamed')}
              {turn !== -1 && <Badge variant="secondary">{turn + 1}</Badge>}
            </Label>
          );
        })}
      </fieldset>
    </>
  );
}

export function BatchDialog(props: Options) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState(() => initialRule(props));
  const [review, setReview] = useState<BatchReview>();
  const [assigned, setAssigned] = useState(false);
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const guard = useDialogGuard(() => {
    setOpen(false);
  });
  const busy = guard.pending;
  const label = t('rotation');

  // The last matching position can roll out of the default range at midnight.
  if (!open && !props.roles.length) {
    return null;
  }

  function update(next: Rotation) {
    setRule(next);
    guard.markDirty();
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setError(undefined);
    const result = await guard.submit(
      props.onBatch(rule, review?.fingerprint).catch(() => 'failed' as const),
    );
    if (typeof result === 'object') {
      setReview(result);
    } else if (result === 'ok') {
      setOpen(false);
      setAssigned(true);
    } else {
      setError(result);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (busy) {
            return;
          }
          if (value) {
            setAssigned(false);
            setOpen(true);
            setError(undefined);
            setRule(initialRule(props));
            setReview(undefined);
          } else {
            guard.dismiss();
          }
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="outline"
            className="border-primary text-primary @max-xl/overview:size-control @max-xl/overview:p-0"
            aria-label={label}
            title={label}
          >
            <Repeat2Icon aria-hidden="true" />
            <span className="@max-xl/overview:hidden">{label}</span>
          </Button>
        </DialogTrigger>
        {guard.confirmation}
        <DialogContent
          data-private=""
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{t('rotation_hint')}</DialogDescription>
          </DialogHeader>
          <form
            className="@container grid min-w-0 gap-3"
            data-unsaved={guard.dirty}
            onSubmit={submit}
          >
            <fieldset
              disabled={busy || Boolean(review)}
              className={review ? 'hidden' : 'grid min-w-0 gap-2'}
            >
              <RotationFields
                roles={props.roles}
                overview={props.overview}
                rule={rule}
                update={update}
              />
            </fieldset>
            {review && (
              <ReviewDates review={review} rule={rule} disabled={busy} overview={props.overview} />
            )}
            {error && <Alert variant="destructive">{t(error)}</Alert>}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (review) {
                    setReview(undefined);
                    setError(undefined);
                  } else {
                    guard.dismiss();
                  }
                }}
              >
                {t(review ? 'edit' : 'close')}
              </Button>
              <Button
                type="submit"
                loading={busy}
                disabled={review ? !review.dates.some((row) => !row.skip) : !rule.users.length}
              >
                {review ? t('apply_rotation') : t('review_dates')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {assigned && <output className="self-center text-primary">{t('rotation_saved')}</output>}
    </>
  );
}
