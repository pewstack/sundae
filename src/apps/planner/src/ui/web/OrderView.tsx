import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookOpenIcon,
  CircleDashedIcon,
  EllipsisIcon,
  GripVerticalIcon,
  MusicIcon,
  PencilIcon,
  Repeat2Icon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { MusicActions, OrderItem, Plan, PlanTime } from '../../contracts';
import { durationLabel, maxItems, orderedItems, sections, timeOrder } from '../../Order';
import { localDate } from '../../Schedule';
import { Resources } from './MusicFields';
import { MusicView } from './MusicView';
import { useNestedPortalKey } from './useNestedPortalKey';

type Editing = {
  onEdit: (item: OrderItem) => void;
  onMove: (from: string, to: string) => void;
  onRepeat: (item: OrderItem) => void;
  onRemove: (item: OrderItem) => void;
};

type ItemLabels = {
  title: string;
  scope?: string;
  action: (key: 'edit_named_item' | 'move_up' | 'move_down' | 'item_options') => string;
};

function useItemLabels(items: OrderItem[], services: PlanTime[]) {
  const t = useTranslations('Planner');
  const titleOf = (item: OrderItem) => item.title || t('placeholder');
  const byTitle = Map.groupBy(orderedItems(items), titleOf);
  return (item: OrderItem): ItemLabels => {
    const title = titleOf(item);
    const scope = item.serviceIds
      ? t('only_at', {
          times: services
            .filter((slot) => item.serviceIds?.includes(slot.id))
            .map((slot) => slot.time)
            .join(' · '),
        })
      : undefined;
    const matches = byTitle.get(title);
    const details =
      matches && matches.length > 1
        ? [
            scope ?? t('all_services'),
            item.key && `${t('song_key')} ${item.key}`,
            item.leader,
            t('item_occurrence', { current: matches.indexOf(item) + 1, total: matches.length }),
          ]
            .filter(Boolean)
            .join(' · ')
        : '';
    return {
      title,
      scope,
      action: (key) => {
        const label = t(key, { name: title });
        return details ? `${label} · ${details}` : label;
      },
    };
  };
}

function ItemTools(props: {
  item: OrderItem;
  labels: ItemLabels;
  previous?: OrderItem;
  next?: OrderItem;
  full: boolean;
  editing: Editing;
}) {
  const t = useTranslations('Planner');
  const { item, editing } = props;
  const portalKey = useNestedPortalKey();
  return (
    <div className="flex items-center">
      {(['up', 'down'] as const).map((direction) => {
        const to = direction === 'up' ? props.previous : props.next;
        const Icon = direction === 'up' ? ArrowUpIcon : ArrowDownIcon;
        const label = props.labels.action(`move_${direction}`);
        return (
          <Button
            key={direction}
            variant="ghost"
            size="icon"
            disabled={!to}
            title={label}
            aria-label={label}
            onClick={() => {
              if (to) {
                editing.onMove(item.id, to.id);
              }
            }}
          >
            <Icon aria-hidden="true" />
          </Button>
        );
      })}
      <DropdownMenu key={portalKey}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={props.labels.action('item_options')}>
            <EllipsisIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              editing.onEdit(item);
            }}
          >
            <PencilIcon aria-hidden="true" />
            {t('edit_item')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={props.full}
            onSelect={() => {
              editing.onRepeat(item);
            }}
          >
            <Repeat2Icon aria-hidden="true" />
            {t('repeat_item')}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              editing.onRemove(item);
            }}
          >
            <Trash2Icon aria-hidden="true" />
            {t('remove_item')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ItemTitle(props: { item: OrderItem; labels: ItemLabels; editing?: Editing }) {
  const t = useTranslations('Planner');
  const { item, editing } = props;
  const dragType = `application/x-sundae-planner-${item.section}`;
  const [over, setOver] = useState(false);
  const icons = { reading: BookOpenIcon, song: MusicIcon, placeholder: CircleDashedIcon };
  const Icon = item.kind === 'heading' || item.kind === 'general' ? undefined : icons[item.kind];
  const content = (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
      {Icon && <Icon aria-label={t(item.kind)} className="size-4 shrink-0 text-primary" />}
      <span
        className={
          item.kind === 'heading' ? 'text-heading-4 text-primary' : 'font-semibold text-heading'
        }
      >
        {props.labels.title}
      </span>
      {item.key && <Badge>{item.key}</Badge>}
      {item.leader && <span className="font-normal text-subtle-foreground">{item.leader}</span>}
      {props.labels.scope && <Badge variant="outline">{props.labels.scope}</Badge>}
    </span>
  );
  if (!editing) {
    return item.kind === 'heading' ? <h5>{content}</h5> : content;
  }
  return (
    <Button
      variant="ghost"
      id={`edit-${item.id}`}
      className={cn(
        'w-full min-w-0 justify-start px-0 text-start',
        over && 'bg-accent ring-1 ring-primary',
      )}
      aria-label={props.labels.action('edit_named_item')}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(dragType, item.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(dragType)) {
          event.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        editing.onMove(event.dataTransfer.getData(dragType), item.id);
      }}
      onClick={() => {
        editing.onEdit(item);
      }}
    >
      <GripVerticalIcon aria-hidden="true" className="cursor-grab" />
      {content}
    </Button>
  );
}

function ItemNotes(props: { item: OrderItem }) {
  const t = useTranslations('Planner');
  return (
    <dl className="grid gap-1 pb-1 text-body-sm whitespace-pre-wrap empty:hidden print:gap-0 print:pb-0">
      {(['cue', 'transition', 'notes', 'music', 'technical'] as const).map(
        (field) =>
          props.item[field] && (
            <div key={field}>
              <dt
                className={cn(
                  'me-2 inline text-caption-bold text-subtle-foreground',
                  field === 'cue' && 'text-primary',
                )}
              >
                {t(field)}
              </dt>
              <dd className="inline">{props.item[field]}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

function useClock(plan: Plan) {
  const format = useFormatter();
  return (service: PlanTime, seconds: number) => {
    const start = plan.starts[service.id];
    if (start === undefined) {
      return '';
    }
    const instant = new Date(start + seconds * 1000);
    const sameDay = localDate(plan.timezone, instant) === plan.date;
    return format.dateTime(instant, {
      timeZone: plan.timezone,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      second: seconds % 60 ? '2-digit' : undefined,
      day: sameDay ? undefined : 'numeric',
      month: sameDay ? undefined : 'short',
    });
  };
}

export type ServiceSelection = {
  selected?: string;
  onSelect: (id: string) => void;
};

export function OrderView(props: {
  service: ServiceSelection;
  plan: Plan;
  editing?: Editing;
  music?: MusicActions;
  changed?: boolean;
}) {
  const t = useTranslations('Planner');
  const { plan, editing } = props;
  const { order } = plan;
  const clock = useClock(plan);
  const { selected, onSelect } = props.service;
  const services = plan.times.filter((slot) => slot.kind === 'service');
  const labelsFor = useItemLabels(order.items, services);
  const runs = services.map((slot) => ({ slot, ...timeOrder(order, slot.id) }));
  const current = runs.find((run) => run.slot.id === selected) ?? runs[0];
  if (!current) {
    return null;
  }
  const list = sections.map((section) => {
    const items = order.items.filter((item) => item.section === section);
    const visible = editing !== undefined || items.some((item) => current.offsets.has(item.id));
    if (!items.length) {
      return null;
    }
    return (
      <section key={section} className={visible ? undefined : 'hidden print:block'}>
        <h4 className="mb-1 break-after-avoid text-caption-bold text-subtle-foreground">
          {t(section)}
        </h4>
        <ol className="divide-y divide-border border-y border-border">
          {items.map((item, index) => {
            const offset = current.offsets.get(item.id);
            const labels = labelsFor(item);
            return (
              <li
                key={item.id}
                className={cn(
                  'min-w-0 grid-cols-[4.25rem_1fr] items-start gap-x-2 py-1.5 @md/order:grid-cols-[5rem_1fr_auto] print:grid print:break-inside-avoid print:grid-cols-[9rem_1fr]! print:py-1',
                  !editing && offset === undefined ? 'hidden' : 'grid',
                )}
              >
                <div
                  className={cn(
                    'grid gap-0.5 text-caption text-subtle-foreground',
                    editing && 'pt-1.5',
                  )}
                  data-numeric
                >
                  {offset !== undefined && (
                    <span className="text-body-sm font-semibold text-foreground print:hidden">
                      {clock(current.slot, offset)}
                    </span>
                  )}
                  {!editing &&
                    runs.map(({ slot, offsets }) => {
                      const start = offsets.get(item.id);
                      return (
                        start !== undefined && (
                          <span key={slot.id} className="hidden print:block">
                            {runs.length > 1 && <span>{slot.time} → </span>}
                            <strong>{clock(slot, start)}</strong>
                          </span>
                        )
                      );
                    })}
                  {item.kind !== 'heading' && <span>{durationLabel(item.duration)}</span>}
                </div>
                <div className="grid min-w-0 gap-1">
                  <ItemTitle item={item} labels={labels} editing={editing} />
                  <ItemNotes item={item} />
                  {props.music && item.sequence && (
                    <span className="text-caption text-primary">
                      {t('sequence')} · {item.sequence.map((part) => part + 1).join(' → ')}
                    </span>
                  )}
                  {props.music && <Resources item={item} />}
                </div>
                {editing && (
                  <div className="col-span-2 justify-self-end @md/order:col-span-1">
                    <ItemTools
                      item={item}
                      labels={labels}
                      editing={editing}
                      previous={items[index - 1]}
                      next={items[index + 1]}
                      full={order.items.length >= maxItems}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    );
  });
  return (
    <div className="@container/order grid min-w-0 gap-3 text-body-sm print:block print:space-y-2">
      <div className="flex flex-wrap gap-2 print:mb-2 print:break-after-avoid" aria-live="polite">
        {runs.map(({ slot, total, overrun }) => (
          <Button
            key={slot.id}
            variant="outline"
            disabled={runs.length === 1}
            className="min-w-0 flex-auto flex-wrap justify-start gap-x-3 gap-y-1 px-2 py-2 text-start font-normal disabled:cursor-default disabled:bg-card disabled:text-foreground aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground print:min-h-0 print:break-inside-avoid print:border-black! print:bg-transparent! print:py-1"
            aria-pressed={slot.id === current.slot.id}
            onClick={() => {
              onSelect(slot.id);
            }}
          >
            <span className="font-semibold" data-numeric>
              {slot.time} – {clock(slot, total)}
            </span>
            {slot.label && <span>{slot.label}</span>}
            <span className="ms-auto" data-numeric>
              {t('total', { length: durationLabel(total) })}
            </span>
            {overrun > 0 && (
              <Badge variant="warning">
                <TriangleAlertIcon aria-hidden="true" />
                {t('overrun', { length: durationLabel(overrun) })}
              </Badge>
            )}
          </Button>
        ))}
      </div>
      {!editing && order.targetMinutes !== null && (
        <p className="text-caption text-subtle-foreground">
          {t('target', { minutes: order.targetMinutes })}
        </p>
      )}
      {editing ||
      plan.cancelled ||
      plan.archived ||
      !order.items.some((item) => item.kind === 'song') ? (
        list
      ) : (
        <Tabs defaultValue="order" className="min-w-0 print:block">
          <TabsList className="print:hidden!" aria-label={t('order')}>
            <TabsTrigger value="order">{t('order_tab')}</TabsTrigger>
            <TabsTrigger value="music">{t('music_tab')}</TabsTrigger>
          </TabsList>
          <TabsContent
            forceMount
            value="order"
            className="grid gap-3 data-[state=inactive]:hidden print:block! print:space-y-2"
          >
            {list}
          </TabsContent>
          <TabsContent value="music" className="min-w-0 print:hidden">
            <MusicView
              key={`${plan.version}.${Boolean(props.music)}`}
              music={props.music}
              changed={props.changed}
              service={current.slot}
              items={orderedItems(order.items).flatMap((item) => {
                const offset = current.offsets.get(item.id);
                return offset === undefined ? [] : [{ item, time: clock(current.slot, offset) }];
              })}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
