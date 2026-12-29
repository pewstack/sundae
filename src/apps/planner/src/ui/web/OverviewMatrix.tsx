import { Button } from '@sundae/design-system/components/button';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { cn } from '@sundae/design-system/lib/utils';
import {
  BookOpenIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MusicIcon,
  UsersIcon,
} from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { ColumnSelection, MatrixLinks, OverviewColumn } from './OverviewCells';
import {
  Confirmed,
  overviewColumn,
  PlanHeading,
  PlanTimes,
  Positions,
  Reading,
  Readiness,
  roleRows,
  Songs,
} from './OverviewCells';
import type { OverviewNavigation } from './useOverviewNavigation';

type Columns = { columns: OverviewColumn[] };

const sections = { plan_column: BookOpenIcon, music_tab: MusicIcon, teams_tab: UsersIcon };

function Section(props: {
  section: keyof typeof sections;
  navigation: OverviewNavigation;
  children: React.ReactNode;
}) {
  const t = useTranslations('Planner');
  const { navigation, section } = props;
  const Icon = sections[section];
  const expanded = navigation.rows[section];
  return (
    <TableBody className="divide-y-0">
      <TableRow>
        <TableHead
          scope="rowgroup"
          colSpan={navigation.visible.length + 1}
          className="rounded-sm border-y-2 border-sheet bg-accent p-0"
        >
          <Button
            variant="ghost"
            size="sm"
            className="sticky start-0 px-2 text-heading-4 text-accent-foreground outline-offset-[-2px]"
            aria-expanded={expanded}
            onClick={() => {
              navigation.handleToggle(section);
            }}
          >
            <Icon className="text-primary" aria-hidden="true" />
            {t(section)}
            <ChevronDownIcon aria-hidden="true" className={expanded ? undefined : '-rotate-90'} />
          </Button>
        </TableHead>
      </TableRow>
      {expanded && props.children}
    </TableBody>
  );
}

function Row(
  props: Columns & {
    name: string;
    label: React.ReactNode;
    children: (column: OverviewColumn) => React.ReactNode;
  },
) {
  return (
    <TableRow data-row={props.name} className="[&>*]:border-b [&>*]:border-border">
      <TableHead scope="row" className="sticky start-0 z-10 bg-sheet px-2 py-1 font-semibold">
        {props.label}
      </TableHead>
      {props.columns.map((column) => (
        <TableCell
          key={column.plan.id}
          data-plan={column.plan.id}
          className={cn('border-s px-2 py-1', column.checked && 'bg-accent/25')}
        >
          {props.children(column)}
        </TableCell>
      ))}
    </TableRow>
  );
}

function PlanRows(props: Columns & { navigation: OverviewNavigation }) {
  const t = useTranslations('Planner');
  const { columns, navigation } = props;
  const hasReadings = columns.some(({ services }) => services.some((service) => service.reading));
  return (
    <Section section="plan_column" navigation={navigation}>
      {(['speaker', 'scripture', 'series', 'season', 'theme', 'worshipLeader'] as const).map(
        (field) =>
          (field === 'speaker' || field === 'scripture' || navigation.rows[field]) && (
            <Row key={field} columns={columns} name={field} label={t(field)}>
              {({ plan, link }) =>
                plan[field] ? (
                  <a
                    className="flex min-h-target items-center rounded-sm hover:text-primary hover:underline"
                    href={link()}
                  >
                    {plan[field]}
                  </a>
                ) : (
                  '—'
                )
              }
            </Row>
          ),
      )}
      {hasReadings && (
        <Row name="reading" columns={columns} label={t('reading')}>
          {(column) => <Reading column={column} />}
        </Row>
      )}
    </Section>
  );
}

function MusicRows(props: Columns & { navigation: OverviewNavigation }) {
  const t = useTranslations('Planner');
  const { columns, navigation } = props;

  return (
    <Section section="music_tab" navigation={navigation}>
      {(['opening', 'response', 'closing', 'additional_songs'] as const).map(
        (slot) =>
          (slot === 'opening' ||
            slot === 'closing' ||
            columns.some(({ slots }) => slots[slot].length)) && (
            <Row key={slot} columns={columns} name={slot} label={t(slot)}>
              {(column) => <Songs column={column} slot={slot} />}
            </Row>
          ),
      )}
      {navigation.rows.readiness && (
        <Row name="readiness" columns={columns} label={t('readiness')}>
          {(column) => <Readiness column={column} />}
        </Row>
      )}
    </Section>
  );
}

function TeamRows(props: Columns & { navigation: OverviewNavigation }) {
  const t = useTranslations('Planner');
  const { columns, navigation } = props;
  return (
    <Section section="teams_tab" navigation={navigation}>
      {navigation.rows.positions &&
        roleRows(columns).map(([key, { role, byPlan }]) => (
          <Row
            key={key}
            columns={columns}
            name="positions"
            label={
              <>
                {role.name}
                {role.seat && ` · ${role.seat}`}
                <span className="block text-caption font-normal text-subtle-foreground">
                  {role.group ?? t('ungrouped')}
                </span>
              </>
            }
          >
            {(column) => <Positions column={column} roles={byPlan.get(column.plan.id)} />}
          </Row>
        ))}
      <Row columns={columns} name="confirmed" label={t('plan_confirmed')}>
        {(column) => <Confirmed column={column} />}
      </Row>
    </Section>
  );
}

function PlanNavigation(props: { navigation: OverviewNavigation; count: number }) {
  const t = useTranslations('Planner');
  const { compact, size, start, visible } = props.navigation;
  const [first] = visible;
  if (props.count <= size) {
    return <span className="sr-only">{t('rows')}</span>;
  }
  return (
    <div className="grid justify-items-center gap-0.5">
      <output className="text-caption text-subtle-foreground" data-numeric>
        {compact ? start + 1 : `${start + 1}–${start + visible.length}`} / {props.count}
        <span className="sr-only">
          {first?.date} {first?.service}
        </span>
      </output>
      <div className="flex flex-wrap justify-center gap-1">
        <Button
          size="icon"
          variant="outline"
          disabled={!start}
          aria-label={t(compact ? 'earlier_plan' : 'previous')}
          onClick={() => {
            props.navigation.move(-1);
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          disabled={start + size >= props.count}
          aria-label={t(compact ? 'later_plan' : 'next')}
          onClick={() => {
            props.navigation.move(1);
          }}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function OverviewMatrix(
  props: MatrixLinks & {
    coordinator: boolean;
    count: number;
    selection: ColumnSelection;
    navigation: OverviewNavigation;
  },
) {
  const t = useTranslations('Planner');
  const { navigation } = props;
  const { compact, visible } = navigation;
  const columns = visible.map((plan) => overviewColumn(plan, props));
  return (
    <section
      ref={navigation.viewport}
      onClickCapture={navigation.handleCapture}
      className={cn(
        '@container isolate max-h-[max(65dvh,100dvh-12rem)] min-w-0 overflow-auto rounded-sm',
        !compact && 'scroll-ps-36',
      )}
      aria-label={t('overview')}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll the matrix in both directions.
      tabIndex={0}
    >
      <table
        aria-label={t('overview')}
        className="w-full table-fixed border-separate border-spacing-0 text-start text-body-sm"
        style={
          compact
            ? undefined
            : { minWidth: `calc(9rem + ${columns.length} * max(12rem, (100cqw - 9rem) / 4))` }
        }
      >
        <TableHeader className="sticky top-0 z-20 bg-sheet data-[pin-dates]:static">
          <TableRow className="data-[sticky]:sticky data-[sticky]:top-0 data-[sticky]:z-20">
            <TableHead
              className={cn('sticky start-0 z-10 bg-sheet px-1 py-0', compact ? 'w-[36%]' : 'w-36')}
            >
              <PlanNavigation navigation={navigation} count={props.count} />
            </TableHead>
            {columns.map((column) => (
              <PlanHeading key={column.plan.id} column={column} selection={props.selection} />
            ))}
          </TableRow>
          <TableRow>
            <TableHead scope="row" className="sticky start-0 z-10 bg-sheet">
              <span className="sr-only">{t('times')}</span>
            </TableHead>
            {columns.map((column) => (
              <PlanTimes key={column.plan.id} column={column} />
            ))}
          </TableRow>
        </TableHeader>
        <PlanRows columns={columns} navigation={navigation} />
        <MusicRows columns={columns} navigation={navigation} />
        {props.coordinator && <TeamRows columns={columns} navigation={navigation} />}
      </table>
    </section>
  );
}
