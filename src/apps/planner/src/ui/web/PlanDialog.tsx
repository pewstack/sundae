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
import { useAppNavigation } from '@sundae/libs/navigation';
import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useTranslations } from 'use-intl';
import type { ChangePlan, PlanChange, PlanResult, ServicesSnapshot } from '../../contracts';
import { localDate } from '../../Schedule';
import { PlanFields } from './PlanFields';
import { servicePath } from './ServicePath';

function startChange(snapshot: ServicesSnapshot, archive: boolean): PlanChange | undefined {
  const { selected, types, view, calendar } = snapshot;
  if (selected) {
    const { id, version } = selected.details;
    return archive
      ? { type: 'archive', id, version, archived: !selected.archived }
      : { type: 'plan', plan: selected.details };
  }
  const type = types.find((item) => item.id === view.serviceTypeId) ?? types[0];
  if (!type?.defaults) {
    return undefined;
  }
  return {
    type: 'plan',
    plan: {
      id: crypto.randomUUID(),
      version: 0,
      serviceTypeId: type.id,
      date: calendar?.day ?? localDate(type.defaults.timezone),
      title: '',
      theme: '',
      scripture: '',
      venue: type.defaults.venue,
      timezone: type.defaults.timezone,
      notes: '',
      times: [
        {
          kind: 'service',
          id: crypto.randomUUID(),
          time: type.defaults.time,
          dayOffset: 0,
          label: '',
        },
      ],
    },
  };
}

const labels = {
  restore: { title: 'restore', hint: 'restore_hint', submit: 'restore', Icon: ArchiveRestoreIcon },
  archive: { title: 'archive', hint: 'archive_hint', submit: 'archive', Icon: ArchiveIcon },
  edit: { title: 'edit_plan', hint: 'plan_hint', submit: 'save_plan', Icon: PencilIcon },
  create: { title: 'new_plan', hint: 'create_hint', submit: 'create_plan', Icon: PlusIcon },
} as const;

export function PlanDialog(props: {
  snapshot: ServicesSnapshot;
  onChange: ChangePlan;
  archive?: boolean;
}) {
  const t = useTranslations('Planner');
  const { pathname, router } = useAppNavigation();
  const [change, setChange] = useState<PlanChange>();
  const [error, setError] = useState<Exclude<PlanResult, 'ok'>>();
  const [pending, startTransition] = useTransition();
  const { selected, view } = props.snapshot;
  const status = selected?.archived ? 'restore' : 'archive';
  const edit = selected ? 'edit' : 'create';
  const { title, hint, submit, Icon } = labels[props.archive ? status : edit];

  function openChange(open: boolean) {
    if (pending) {
      return;
    }
    setError(undefined);
    // Keep the original version for the entire edit, even if the page refreshes.
    setChange(open ? startChange(props.snapshot, Boolean(props.archive)) : undefined);
  }

  function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!change || pending) {
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await props.onChange(change).catch(() => 'failed' as const);
      if (result !== 'ok') {
        setError(result);
        return;
      }
      setChange(undefined);
      if (change.type === 'plan' && !change.plan.version) {
        router.push(servicePath(pathname, { ...view, plan: change.plan.id }));
      } else if (change.type === 'archive' && change.archived && !props.snapshot.canViewArchives) {
        router.replace(pathname);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <Dialog open={Boolean(change)} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button variant={props.archive ? 'outline' : 'default'}>
          <Icon aria-hidden="true" />
          {t(title)}
        </Button>
      </DialogTrigger>
      <DialogContent
        data-private=""
        className={props.archive ? undefined : '@container sm:max-w-3xl'}
      >
        <DialogHeader>
          <DialogTitle>{t(title)}</DialogTitle>
          <DialogDescription>{t(hint)}</DialogDescription>
        </DialogHeader>
        {change && (
          <form className="grid gap-4" onSubmit={save}>
            {change.type === 'plan' && (
              <fieldset className="grid min-w-0 gap-4" disabled={pending}>
                <PlanFields
                  types={props.snapshot.types}
                  value={change.plan}
                  onChange={(plan) => {
                    setChange({ type: 'plan', plan });
                  }}
                />
              </fieldset>
            )}
            <div className="sticky -bottom-4 grid gap-2 border-t border-border bg-popover py-3">
              {error && <Alert variant="destructive">{t(error)}</Alert>}
              <DialogFooter>
                <DialogClose asChild>
                  <Button disabled={pending} variant="outline">
                    {t('cancel_edit')}
                  </Button>
                </DialogClose>
                <Button type="submit" loading={pending}>
                  {t(submit)}
                </Button>
              </DialogFooter>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
