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
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  PlannerActions,
  PlannerChange,
  PlannerResult,
  RescheduleReview,
  ServiceType,
} from '../../contracts';
import { validTimes } from '../../Schedule';
import { PlanFields, TypeFields } from './PlanFields';
import { useDialogGuard } from './PlannerGuard';
import { ReschedulePreview } from './ReschedulePreview';
import { useChangeDialog } from './useChangeDialog';

function ChangeFields(props: {
  change: PlannerChange;
  types?: ServiceType[];
  sameDate: boolean;
  error?: Exclude<PlannerResult, 'ok'>;
  update: (next: PlannerChange) => void;
}) {
  const t = useTranslations('Planner');
  const { change, sameDate, error, update } = props;
  return (
    <>
      {(change.type === 'publish' || (change.type === 'cancel' && change.cancelled)) && (
        <Label className="py-1">
          <Checkbox
            checked={change.notify ?? false}
            onCheckedChange={(value) => {
              update({ ...change, notify: value === true });
            }}
          />
          {t('notify_plan')}
        </Label>
      )}
      {change.type === 'plan' && (
        <PlanFields
          types={props.types ?? []}
          value={change.plan}
          onChange={(plan) => {
            update({ type: 'plan', plan });
          }}
        />
      )}
      {change.type === 'serviceType' && (
        <TypeFields
          value={change.serviceType}
          duplicate={error === 'duplicate_type'}
          onChange={(serviceType) => {
            update({ type: 'serviceType', serviceType });
          }}
        />
      )}
      {change.type === 'saveTemplate' && (
        <Field
          label={t('template_name')}
          error={error === 'duplicate_template' ? t(error) : undefined}
        >
          <Input
            name="name"
            required
            pattern=".*\S.*"
            maxLength={100}
            value={change.name}
            onChange={(event) => {
              update({ ...change, name: event.target.value });
            }}
          />
        </Field>
      )}
      {(change.type === 'copy' || change.type === 'useTemplate') && (
        <Field label={t('new_date')} error={sameDate ? t('same_date') : undefined}>
          <Input
            name="date"
            type="date"
            required
            value={change.date}
            onChange={(event) => {
              update({ ...change, date: event.target.value });
            }}
          />
        </Field>
      )}
    </>
  );
}

export function ChangeDialog(props: {
  title: string;
  hint: string;
  submit?: string;
  destructive?: boolean;
  children: React.ReactElement;
  create: () => PlannerChange;
  types?: ServiceType[];
  sourceDate?: string;
  planVersion?: number;
  previewReschedule?: PlannerActions['previewReschedule'];
  onSave: PlannerActions['change'];
  onDiscard?: () => void;
}) {
  const t = useTranslations('Planner');
  const {
    value: change,
    setValue: setChange,
    pending: saving,
    save,
  } = useChangeDialog<PlannerChange>(props);
  const guard = useDialogGuard(() => {
    setChange(undefined);
    props.onDiscard?.();
  });
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const [review, setReview] = useState<RescheduleReview>();
  const [reconfirm, setReconfirm] = useState(true);
  const pending = saving || guard.pending;
  const blocked = review?.positions.some((row) => row.blocked);
  const sameDate = change?.type === 'copy' && change.date === props.sourceDate;

  function update(next: PlannerChange) {
    setChange(next);
    setReview(undefined);
    guard.markDirty();
    setError(undefined);
  }

  async function submitChange(input: PlannerChange) {
    if (input.type !== 'plan') {
      return await save(input);
    }
    if (review) {
      return await save({ ...input, review: { token: review.token, reconfirm } });
    }
    const result = await save(input);
    if (result === 'review_schedule' && props.previewReschedule) {
      return await props.previewReschedule(input.plan).catch(() => 'failed' as const);
    }
    return result;
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!change || pending || sameDate || blocked) {
      return;
    }
    if (change.type === 'plan' && !validTimes(change.plan.times)) {
      event.currentTarget.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const result = await guard.submit(submitChange(change));
    if (typeof result === 'object') {
      setError(undefined);
      setReview(result);
      setReconfirm(true);
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('#planner-reschedule')?.focus();
      });
    } else if (result !== 'ok') {
      setReview(undefined);
      setError(result);
    }
  }

  return (
    <Dialog
      open={Boolean(change)}
      onOpenChange={(open) => {
        if (pending) {
          return;
        }
        if (!open && guard.dirty) {
          guard.dismiss();
        } else {
          setChange(open ? props.create() : undefined);
          setReview(undefined);
          setError(undefined);
        }
      }}
    >
      <DialogTrigger asChild>{props.children}</DialogTrigger>
      {guard.confirmation}
      <DialogContent
        data-private=""
        className={change?.type === 'plan' ? 'sm:max-w-2xl' : undefined}
        onInteractOutside={(event) => {
          if (guard.dirty) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.hint}</DialogDescription>
        </DialogHeader>
        <form
          aria-label={props.title}
          data-unsaved={guard.dirty}
          className="@container grid min-w-0 gap-3"
          onSubmit={submit}
        >
          <fieldset disabled={pending} className="grid min-w-0 gap-3 empty:hidden">
            {review && (
              <ReschedulePreview review={review} reconfirm={reconfirm} onReconfirm={setReconfirm} />
            )}
            {!review && change && (
              <ChangeFields
                change={change}
                types={props.types}
                sameDate={sameDate}
                error={error}
                update={update}
              />
            )}
          </fieldset>
          {error && error !== 'duplicate_type' && error !== 'duplicate_template' && (
            <Alert variant="destructive">{t(error)}</Alert>
          )}
          <DialogFooter>
            {review && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setReview(undefined);
                }}
              >
                {t('edit_plan')}
              </Button>
            )}
            <DialogClose asChild>
              <Button disabled={pending} variant="outline">
                {t('close')}
              </Button>
            </DialogClose>
            <Button
              type="submit"
              loading={pending}
              disabled={sameDate || blocked}
              variant={props.destructive ? 'destructive' : 'default'}
            >
              {review ? t('apply_reschedule') : (props.submit ?? props.title)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
