import { UserAvatar } from '@sundae/app-users/ui/web';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookOpenIcon,
  CircleDashedIcon,
  EllipsisIcon,
  GripVerticalIcon,
  MusicIcon,
  PaperclipIcon,
  PencilIcon,
  Repeat2Icon,
  Trash2Icon,
  ChevronDownIcon,
  Columns3Icon,
  ListIcon,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { OrderItem, PlanTime } from '../../contracts';
import { durationLabel, maxItems, sections } from '../../Order';
import { slotClock } from '../../Schedule';
import type { AttachmentProps } from './Attachments';
import { ItemAttachments } from './Attachments';
import { LibraryDialog } from './MediaLibrary';
import { Resources } from './MusicFields';
import type { OrderTimes } from './OrderTimes';
import { ServiceEnd, ServicePicker, StartCells, TimeHeadings } from './OrderTimes';
import { useNestedPortalKey } from './useNestedPortalKey';

type Editing = {
  onEdit: (item: OrderItem) => void;
  onMove: (from: string, to: string) => void;
  onRepeat: (item: OrderItem) => void;
  onRemove: (item: OrderItem) => void;
};

type ItemLabels = {
  title: string;
  name: string;
  scope?: string;
  action: (key: 'edit_named_item' | 'move_up' | 'move_down' | 'item_options') => string;
};

function useItemLabels(items: OrderItem[], services: PlanTime[]) {
  const t = useTranslations('Planner');
  const titleOf = (item: OrderItem) => item.title || t('placeholder');
  const byTitle = Map.groupBy(items, titleOf);
  return (item: OrderItem): ItemLabels => {
    const title = titleOf(item);
    const scope = item.serviceIds
      ? t('only_at', {
          times: services
            .filter((slot) => item.serviceIds?.includes(slot.id))
            .map((slot) => slotClock(slot))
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
      name: details ? `${title} · ${details}` : title,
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
  attachments: AttachmentProps;
}) {
  const t = useTranslations('Planner');
  const { item, editing } = props;
  const portalKey = useNestedPortalKey();
  const trigger = useRef<HTMLButtonElement>(null);
  const [attachVersion, setAttachVersion] = useState<number>();
  const { actions, target, choices = [] } = props.attachments;
  const attaching = attachVersion === target.version;
  return (
    <div className="print:hidden">
      <DropdownMenu key={portalKey}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            aria-label={props.labels.action('item_options')}
          >
            <EllipsisIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          data-private=""
          onCloseAutoFocus={(event) => {
            if (attaching) {
              event.preventDefault();
            }
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              editing.onEdit(item);
            }}
          >
            <PencilIcon aria-hidden="true" />
            {t('edit_item')}
          </DropdownMenuItem>
          {actions && (
            <DropdownMenuItem
              onSelect={() => {
                setAttachVersion(target.version);
              }}
            >
              <PaperclipIcon aria-hidden="true" />
              {t('media_item')}
            </DropdownMenuItem>
          )}
          {(['up', 'down'] as const).map((direction) => {
            const to = direction === 'up' ? props.previous : props.next;
            const Icon = direction === 'up' ? ArrowUpIcon : ArrowDownIcon;
            const label = props.labels.action(`move_${direction}`);
            return (
              <DropdownMenuItem
                key={direction}
                disabled={!to}
                aria-label={label}
                onSelect={() => {
                  if (to) {
                    editing.onMove(item.id, to.id);
                  }
                }}
              >
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuItem>
            );
          })}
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
      {actions && attaching && (
        <LibraryDialog
          actions={actions}
          destination={{ target, choices }}
          label={t('media_item')}
          fromMenu={{
            trigger,
            onClose: () => {
              setAttachVersion(undefined);
            },
          }}
        />
      )}
    </div>
  );
}

function ItemTitle(props: {
  item: OrderItem;
  labels: ItemLabels;
  editing?: Editing;
  scopeClass?: string;
  previous?: OrderItem;
  next?: OrderItem;
  selected?: boolean;
}) {
  const t = useTranslations('Planner');
  const { item, editing } = props;
  const dragType = `application/x-sundae-planner-${item.section}`;
  const [over, setOver] = useState(false);
  const icons = {
    reading: BookOpenIcon,
    song: MusicIcon,
    placeholder: CircleDashedIcon,
    general: ListIcon,
  };
  const Icon = item.kind === 'heading' ? undefined : icons[item.kind];
  const content = (
    <span className="flex min-w-0 items-center gap-2">
      {Icon && <Icon aria-label={t(item.kind)} className="size-4 shrink-0 text-primary" />}
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span
          className={item.kind === 'heading' ? 'text-heading-3 text-heading' : 'text-foreground'}
        >
          {props.labels.title}
        </span>
        {props.labels.scope && (
          <Badge variant="outline" className={cn('print:inline-flex!', props.scopeClass)}>
            {props.labels.scope}
          </Badge>
        )}
      </span>
    </span>
  );
  if (!editing) {
    return item.kind === 'heading' ? <h3>{content}</h3> : content;
  }
  return (
    <Button
      variant="ghost"
      id={`edit-${item.id}`}
      className={cn(
        'min-w-0 flex-1 scroll-mt-14 justify-start px-0 text-start font-normal print:py-0',
        over && 'bg-accent ring-1 ring-primary',
      )}
      aria-label={props.labels.action('edit_named_item')}
      aria-expanded={props.selected}
      aria-controls={props.selected ? 'order-editor' : undefined}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onKeyDown={(event) => {
        if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault();
          const neighbor = event.key === 'ArrowUp' ? props.previous : props.next;
          if (neighbor) {
            editing.onMove(item.id, neighbor.id);
          }
        }
      }}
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
      <GripVerticalIcon aria-hidden="true" className="cursor-grab print:hidden" />
      {content}
    </Button>
  );
}

const noteFields = ['cue', 'transition', 'notes', 'music', 'technical'] as const;

function ItemNotes(props: { item: OrderItem; music: boolean; title: string }) {
  const t = useTranslations('Planner');
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const { item, music } = props;
  if (
    !noteFields.some((field) => item[field]) &&
    !(music && (item.sequence || item.recording || item.resource))
  ) {
    return null;
  }
  return (
    <>
      <Button
        className="px-0 text-caption print:hidden"
        variant="link"
        aria-label={t('item_notes', { name: props.title })}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => {
          setExpanded(!expanded);
        }}
      >
        <ChevronDownIcon aria-hidden="true" className={expanded ? 'rotate-180' : undefined} />
        {t('notes')}
      </Button>
      <div
        id={id}
        className={cn('pb-1 text-body-sm print:block print:pb-0', !expanded && 'hidden')}
      >
        <dl className="grid gap-1 whitespace-pre-wrap print:gap-0">
          {noteFields.map(
            (field) =>
              item[field] && (
                <div key={field}>
                  <dt className="me-2 inline text-caption-bold text-subtle-foreground">
                    {t(field)}
                  </dt>
                  <dd className="inline">{item[field]}</dd>
                </div>
              ),
          )}
        </dl>
        {music && item.sequence && (
          <span className="text-caption text-primary">
            {t('sequence')} · {item.sequence.map((part) => part + 1).join(' → ')}
          </span>
        )}
        {music && <Resources item={item} />}
      </div>
    </>
  );
}

export const defaultColumns = { length: true, song_key: true, item_leader: true };

export function OrderColumns(props: {
  columns: typeof defaultColumns;
  onChange: (columns: typeof defaultColumns) => void;
}) {
  const t = useTranslations('Planner');
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="outline" aria-label={t('columns')} title={t('columns')}>
          <Columns3Icon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label={t('columns')}>
        {(['length', 'song_key', 'item_leader'] as const).map((field) => (
          <DropdownMenuCheckboxItem
            key={field}
            checked={props.columns[field]}
            onCheckedChange={(checked) => {
              props.onChange({ ...props.columns, [field]: checked });
            }}
            onSelect={(event) => {
              event.preventDefault();
            }}
          >
            {t(field)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Leader(props: { name: string }) {
  return (
    <span className="flex items-center gap-2">
      <UserAvatar user={{ name: props.name }} className="hidden @4xl/order:flex print:hidden!" />
      <span className="min-w-0">{props.name}</span>
    </span>
  );
}

export function OrderView(props: {
  notes: (itemId: string) => React.ReactNode;
  attachments: (itemId: string) => AttachmentProps;
  times: OrderTimes;
  columns?: typeof defaultColumns;
  editing?: Editing;
  music: boolean;
  selected?: string;
}) {
  const t = useTranslations('Planner');
  const { times, editing, columns = defaultColumns } = props;
  const { items, runs } = times;
  const labelsFor = useItemLabels(
    items,
    runs.map((run) => run.slot),
  );
  const groups = Map.groupBy(items, (item) => item.section);
  const lengthClass = cn(
    'w-14 px-1 text-center @xl/order:w-16 print:table-cell',
    !columns.length && 'hidden',
  );
  const leaderClass = cn(
    'min-w-0 w-1/6 flex-1 px-1 @4xl/order:w-1/5 print:table-cell',
    !columns.item_leader && 'hidden',
  );
  const keyClass = cn(
    'w-12 px-1 text-center @4xl/order:w-16',
    !columns.song_key && 'hidden print:table-cell',
    !items.some((item) => item.key) && 'hidden print:hidden',
  );
  const { colSpan } = times;
  if (!times.current) {
    return null;
  }
  return (
    <div className="@container/order min-w-0 text-body-sm">
      {editing && <p className="sr-only">{t('order_hint')}</p>}
      <ServicePicker times={times} className={times.pickerClass} />
      {!items.length && <p className="py-3 text-subtle-foreground">{t('empty_order')}</p>}
      {(items.length > 0 || times.target !== null || editing) && (
        <table
          className="w-full text-start @max-lg/order:not-print:block @max-lg/order:not-print:*:block @max-lg/order:not-print:[&_tr]:flex @max-lg/order:not-print:[&_tr]:flex-wrap @max-lg/order:not-print:[&_tr]:items-center"
          aria-label={t('order')}
        >
          <TableHeader className="sticky top-0 z-10 bg-sheet print:static">
            <TableRow>
              <TimeHeadings times={times} />
              <TableHead className={lengthClass}>{t('length')}</TableHead>
              <TableHead className="px-1 @max-lg/order:not-print:sr-only">
                {t('order_item')}
              </TableHead>
              <TableHead className={leaderClass}>{t('item_leader')}</TableHead>
              <TableHead className={keyClass}>{t('song_key')}</TableHead>
            </TableRow>
          </TableHeader>
          {sections.map((section) => {
            const rows = groups.get(section) ?? [];
            if (!rows.length && section !== 'during') {
              return null;
            }
            return (
              <TableBody key={section} className="print:[&_tr]:break-inside-avoid">
                {rows.length > 0 && (section !== 'during' || groups.size > 1) && (
                  <TableRow className="print:break-after-avoid">
                    <TableHead
                      scope="rowgroup"
                      colSpan={colSpan}
                      className="px-1 text-caption-bold text-subtle-foreground"
                    >
                      {t(section)}
                    </TableHead>
                  </TableRow>
                )}
                {rows.map((item, index) => {
                  const heading = item.kind === 'heading';
                  const labels = labelsFor(item);
                  const attachments = props.attachments(item.id);
                  return (
                    <TableRow
                      key={item.id}
                      id={`order-row-${item.id}`}
                      tabIndex={-1}
                      data-state={props.selected === item.id ? 'selected' : undefined}
                      className={cn(
                        'scroll-mt-14',
                        heading && 'print:break-after-avoid',
                        props.selected === item.id &&
                          'bg-accent! [&>:first-child]:shadow-[inset_4px_0_var(--color-primary)]',
                      )}
                    >
                      {!heading && (
                        <>
                          <StartCells times={times} id={item.id} />
                          <TableCell className={lengthClass} data-numeric>
                            {durationLabel(item.duration)}
                          </TableCell>
                        </>
                      )}
                      <TableHead
                        scope="row"
                        colSpan={heading ? colSpan : 1}
                        className={cn(
                          'min-w-0 px-1 text-body-sm font-normal @max-lg/order:not-print:order-first @max-lg/order:not-print:w-full',
                          !heading && '@max-lg/order:not-print:py-0.5',
                          heading && 'rounded-sm bg-accent px-3',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <ItemTitle
                            item={item}
                            labels={labels}
                            editing={editing}
                            selected={props.selected === item.id}
                            previous={rows[index - 1]}
                            next={rows[index + 1]}
                            scopeClass={heading ? undefined : times.pickerClass}
                          />
                          <ItemAttachments {...attachments} name={labels.name} />
                          {editing && (
                            <ItemTools
                              item={item}
                              labels={labels}
                              attachments={attachments}
                              editing={editing}
                              previous={rows[index - 1]}
                              next={rows[index + 1]}
                              full={items.length >= maxItems}
                            />
                          )}
                        </div>
                        {item.leader && heading && (
                          <span className="block text-caption text-subtle-foreground">
                            {item.leader}
                          </span>
                        )}
                        {props.notes(item.id)}
                        <ItemNotes item={item} music={props.music} title={labels.title} />
                      </TableHead>
                      {!heading && (
                        <>
                          <TableCell className={leaderClass}>
                            {item.leader && <Leader name={item.leader} />}
                          </TableCell>
                          <TableCell className={keyClass}>
                            {item.key && <Badge className="rounded-sm">{item.key}</Badge>}
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  );
                })}
                {section === 'during' && <ServiceEnd times={times} lengthClass={lengthClass} />}
              </TableBody>
            );
          })}
        </table>
      )}
    </div>
  );
}
