import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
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
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { PlannerActions, PlannerChange, PlannerResult, ServiceType } from '../../contracts';
import { validTimes } from '../../Schedule';
import { PlanFields, TypeFields } from './PlanFields';

export function ChangeDialog(props: {
  title: string;
  hint: string;
  submit?: string;
  destructive?: boolean;
  children: React.ReactElement;
  create: () => PlannerChange;
  types?: ServiceType[];
  sourceDate?: string;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const [change, setChange] = useState<PlannerChange>();
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const sameDate = change?.type === 'copy' && change.date === props.sourceDate;

  function update(next: PlannerChange) {
    setChange(next);
    setDirty(true);
    setError(undefined);
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!change || pending || sameDate) {
      return;
    }
    if (change.type === 'plan' && !validTimes(change.plan.times)) {
      event.currentTarget.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setPending(true);
    const result = await props.onSave(change);
    setPending(false);
    if (result === 'ok') {
      setChange(undefined);
    } else {
      setError(result);
    }
  }

  return (
    <Dialog
      open={Boolean(change)}
      onOpenChange={(open) => {
        if (!pending) {
          setChange(open ? props.create() : undefined);
          setError(undefined);
          setDirty(false);
        }
      }}
    >
      <DialogTrigger asChild>{props.children}</DialogTrigger>
      <DialogContent
        className={change?.type === 'plan' ? 'sm:max-w-2xl' : undefined}
        onInteractOutside={(event) => {
          if (dirty) {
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
          data-unsaved={dirty}
          className="@container grid min-w-0 gap-3"
          onSubmit={submit}
        >
          <fieldset disabled={pending} className="grid min-w-0 gap-3 empty:hidden">
            {change?.type === 'plan' && (
              <PlanFields
                types={props.types ?? []}
                value={change.plan}
                onChange={(plan) => {
                  update({ type: 'plan', plan });
                }}
              />
            )}
            {change?.type === 'serviceType' && (
              <TypeFields
                value={change.serviceType}
                duplicate={error === 'duplicate_type'}
                onChange={(serviceType) => {
                  update({ type: 'serviceType', serviceType });
                }}
              />
            )}
            {change?.type === 'copy' && (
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
          </fieldset>
          {error && error !== 'duplicate_type' && <Alert variant="destructive">{t(error)}</Alert>}
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={pending} variant="outline">
                {t('close')}
              </Button>
            </DialogClose>
            <Button
              type="submit"
              loading={pending}
              disabled={sameDate}
              variant={props.destructive ? 'destructive' : 'default'}
            >
              {props.submit ?? props.title}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
