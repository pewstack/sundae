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
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  PlanEdit,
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
  error?: Exclude<PlannerResult, 'ok'>;
  update: (next: PlannerChange) => void;
}) {
  const t = useTranslations('Planner');
  const { change, error, update } = props;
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
    </>
  );
}

function planTitle(plan: PlanEdit, types?: ServiceType[]) {
  return plan.title || types?.find((type) => type.id === plan.serviceTypeId)?.name;
}

// A refresh can remove staffing access or replace the draft during review.
function reviewError(options: {
  change?: PlannerChange;
  planVersion?: number;
  previewReschedule?: PlannerActions['previewReschedule'];
}) {
  if (!options.previewReschedule) {
    return 'reschedule_access';
  }
  if (
    options.change?.type === 'plan' &&
    options.planVersion !== undefined &&
    options.planVersion !== options.change.plan.version
  ) {
    return 'conflict';
  }
  return null;
}

export function ChangeDialog(props: {
  title: string;
  hint: string;
  submit?: string;
  destructive?: boolean;
  children: React.ReactElement;
  create: () => PlannerChange;
  types?: ServiceType[];
  planVersion?: number;
  published?: boolean;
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
  const title = useRef<HTMLHeadingElement>(null);
  const pending = saving || guard.pending;
  const width = change?.type === 'plan' ? 'sm:max-w-2xl' : undefined;

  const invalidReview =
    review &&
    reviewError({
      change,
      planVersion: props.planVersion,
      previewReschedule: props.previewReschedule,
    });
  if (invalidReview) {
    setReview(undefined);
    setError(invalidReview);
  }

  function edit() {
    setReview(undefined);
    requestAnimationFrame(() => title.current?.focus());
  }

  function update(next: PlannerChange) {
    setChange(next);
    setReview(undefined);
    guard.markDirty();
    setError(undefined);
  }

  async function submitChange(input: PlannerChange) {
    const result = await save(input);
    if (result === 'review_schedule' && input.type === 'plan' && props.previewReschedule) {
      return await props.previewReschedule(input.plan).catch(() => 'failed' as const);
    }
    return result;
  }

  async function submit(input: PlannerChange) {
    if (pending) {
      return;
    }
    const result = await guard.submit(submitChange(input));
    if (typeof result === 'object') {
      setError(undefined);
      setReview(result);
    } else if (result !== 'ok') {
      if (review) {
        edit();
      }
      setError(result);
    }
  }

  function submitEdit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (change?.type === 'plan' && !validTimes(change.plan.times)) {
      event.currentTarget.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    if (change) {
      void submit(change);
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
        className={review ? 'sm:max-w-4xl sm:gap-4 sm:p-6' : width}
        onInteractOutside={(event) => {
          if (guard.dirty) {
            event.preventDefault();
          }
        }}
      >
        {review && change?.type === 'plan' ? (
          <ReschedulePreview
            review={review}
            title={planTitle(change.plan, props.types) ?? props.title}
            published={Boolean(props.published)}
            pending={pending}
            onBack={edit}
            onApply={(reconfirm) => {
              void submit({
                ...change,
                review: { token: review.token, reconfirm },
              });
            }}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle ref={title} tabIndex={-1}>
                {props.title}
              </DialogTitle>
              <DialogDescription>{props.hint}</DialogDescription>
            </DialogHeader>
            <form
              aria-label={props.title}
              data-unsaved={guard.dirty}
              className="@container grid min-w-0 gap-3"
              onSubmit={submitEdit}
            >
              <fieldset disabled={pending} className="grid min-w-0 gap-3 empty:hidden">
                {change && (
                  <ChangeFields change={change} types={props.types} error={error} update={update} />
                )}
              </fieldset>
              {error && error !== 'duplicate_type' && error !== 'duplicate_template' && (
                <Alert variant="destructive">{t(error)}</Alert>
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button disabled={pending} variant="outline">
                    {t('close')}
                  </Button>
                </DialogClose>
                <Button
                  type="submit"
                  loading={pending}
                  variant={props.destructive ? 'destructive' : 'default'}
                >
                  {props.submit ?? props.title}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
