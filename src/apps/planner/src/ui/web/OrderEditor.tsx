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
import { ListOrderedIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  LeaderChoice,
  Volunteer,
  MusicActions,
  OrderItem,
  Plan,
  PlannerActions,
  PlannerResult,
  ServiceOrder,
} from '../../contracts';
import { maxItems, moveItem, orderedItems, withoutChartDetails } from '../../Order';
import { ItemDialog } from './ItemDialog';
import { LibrarySong } from './LibrarySong';
import type { ServiceSelection } from './OrderTimes';
import { useOrderTimes } from './OrderTimes';
import { OrderView } from './OrderView';
import { useChangeDialog } from './useChangeDialog';

function focusItem(item?: OrderItem) {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(item ? `#edit-${item.id}` : '#add-item')?.focus();
  });
}

function EditorContent(props: {
  plan: Plan;
  service: ServiceSelection;
  music?: MusicActions;
  members?: Volunteer[];
  leaders?: LeaderChoice[];
  pending: boolean;
  onSave: (order: ServiceOrder) => Promise<PlannerResult>;
}) {
  const t = useTranslations('Planner');
  const [order, setOrder] = useState(props.plan.order);
  const [editing, setEditing] = useState<OrderItem | 'add'>();
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const [announcement, setAnnouncement] = useState('');
  const { items } = order;
  const times = useOrderTimes({ ...props.plan, order }, props.service);

  function update(next: ServiceOrder) {
    setOrder(next);
    setError(undefined);
  }
  function apply(item: OrderItem) {
    const index = items.findIndex((entry) => entry.id === item.id);
    const next = index === -1 ? [...items, item] : items.with(index, item);
    update({
      ...order,
      items: orderedItems(next),
    });
    setEditing(undefined);
    focusItem(item);
  }
  function move(from: string, to: string) {
    const next = moveItem(items, { from, to });
    const moved = next.find((item) => item.id === from);
    if (!moved || next === items) {
      return;
    }
    update({ ...order, items: next });
    setAnnouncement(
      t('moved', { name: moved.title || t('placeholder'), position: next.indexOf(moved) + 1 }),
    );
    focusItem(moved);
  }
  function repeat(item: OrderItem) {
    const copy = {
      ...(props.music ? item : withoutChartDetails(item)),
      id: crypto.randomUUID(),
      revisionId: props.music ? item.revisionId : undefined,
      memberId: props.members ? item.memberId : undefined,
    };
    update({ ...order, items: items.toSpliced(items.indexOf(item) + 1, 0, copy) });
    focusItem(copy);
  }
  function remove(item: OrderItem) {
    const index = items.indexOf(item);
    const next = items.toSpliced(index, 1);
    update({ ...order, items: next });
    focusItem(next[index] ?? next[index - 1]);
  }
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!props.pending) {
      const result = await props.onSave(order);
      if (result !== 'ok') {
        setError(result);
      }
    }
  }

  return (
    <DialogContent
      data-private=""
      data-unsaved={order !== props.plan.order}
      className="scroll-pb-24 sm:max-w-3xl"
      onInteractOutside={(event) => {
        if (order !== props.plan.order) {
          event.preventDefault();
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>{t('edit_order')}</DialogTitle>
        <DialogDescription>{t('order_hint')}</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-3" onSubmit={submit}>
        <fieldset className="grid min-w-0 gap-3" disabled={props.pending}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <Field label={t('target_minutes')}>
              <Input
                type="number"
                min={1}
                max={1440}
                value={order.targetMinutes ?? ''}
                onChange={(event) => {
                  update({
                    ...order,
                    targetMinutes: event.target.value ? event.target.valueAsNumber : null,
                  });
                }}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {props.music && items.length < maxItems && (
                <LibrarySong music={props.music} onChange={apply} />
              )}
              <Button
                id="add-item"
                variant="outline"
                disabled={items.length >= maxItems}
                onClick={() => {
                  setEditing('add');
                }}
              >
                <PlusIcon aria-hidden="true" />
                {t('add_item')}
              </Button>
            </div>
          </div>
          <OrderView
            times={times}
            music={Boolean(props.music)}
            editing={{
              onEdit: setEditing,
              onMove: move,
              onRepeat: repeat,
              onRemove: remove,
            }}
          />
          <output className="sr-only">{announcement}</output>
        </fieldset>
        <div className="sticky -bottom-4 grid gap-2 border-t border-border bg-popover py-3">
          {error && <Alert variant="destructive">{t(error)}</Alert>}
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={props.pending} variant="outline">
                {t('close')}
              </Button>
            </DialogClose>
            <Button type="submit" loading={props.pending}>
              {t('save_order')}
            </Button>
          </DialogFooter>
        </div>
      </form>
      {editing && (
        <ItemDialog
          members={props.members}
          leaders={props.leaders}
          music={props.music}
          initial={editing === 'add' ? undefined : editing}
          services={props.plan.times.filter((slot) => slot.kind === 'service')}
          onCancel={() => {
            setEditing(undefined);
            focusItem(editing === 'add' ? undefined : editing);
          }}
          onApply={apply}
        />
      )}
    </DialogContent>
  );
}

export function OrderEditor(props: {
  plan: Plan;
  service: ServiceSelection;
  music?: MusicActions;
  members?: Volunteer[];
  leaders?: LeaderChoice[];
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  // Keep the service clocks and the expected version together until the editor closes.
  const {
    value: base,
    setValue: setBase,
    pending,
    save,
  } = useChangeDialog<Plan>({
    onSave: props.onSave,
    planVersion: props.plan.version,
  });
  return (
    <Dialog
      open={Boolean(base)}
      onOpenChange={(open) => {
        if (!pending) {
          setBase(open ? props.plan : undefined);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <ListOrderedIcon aria-hidden="true" />
          {t('edit_order')}
        </Button>
      </DialogTrigger>
      {base && (
        <EditorContent
          members={props.members}
          leaders={props.leaders}
          service={props.service}
          plan={base}
          music={props.music}
          pending={pending}
          onSave={async (order) =>
            await save({
              type: 'order',
              id: base.id,
              version: base.version,
              order,
            })
          }
        />
      )}
    </Dialog>
  );
}
