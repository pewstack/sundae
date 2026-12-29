import { useLayoutEffect, useRef, useState } from 'react';
import type { OverviewPlan, OverviewSummary, ComparisonRow } from '../../contracts';
import { overviewPageSize } from '../../MultiWeek';
import { rowKeys } from './OverviewControls';
import type { RowSettings } from './OverviewControls';

const defaults: RowSettings = {
  plan_column: true,
  music_tab: true,
  teams_tab: true,
  season: false,
  series: false,
  theme: false,
  worshipLeader: false,
  readiness: true,
  positions: true,
};

const key = 'planner.overviewPosition';

// A focus hint only. Never persist URLs, staffing IDs, filters, or cell contents.
function focusHint(link: HTMLAnchorElement) {
  const section = link.closest('tr')?.dataset.row ?? '';
  let value = 0;
  for (const char of section + link.href) {
    value = Math.imul(value, 31) + (char.codePointAt(0) ?? 0);
  }
  return value;
}

function readPosition() {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) {
      return null;
    }
    sessionStorage.removeItem(key);
    const value: unknown = JSON.parse(raw);
    if (
      value &&
      typeof value === 'object' &&
      'plan' in value &&
      typeof value.plan === 'string' &&
      'hint' in value &&
      typeof value.hint === 'number' &&
      'top' in value &&
      typeof value.top === 'number' &&
      'left' in value &&
      typeof value.left === 'number' &&
      'pageTop' in value &&
      typeof value.pageTop === 'number' &&
      'changes' in value &&
      Array.isArray(value.changes)
    ) {
      const rows = { ...defaults };
      for (const row of rowKeys) {
        if (value.changes.includes(row)) {
          rows[row] = !defaults[row];
        }
      }
      return {
        plan: value.plan,
        hint: value.hint,
        top: value.top,
        left: value.left,
        pageTop: value.pageTop,
        rows,
      };
    }
  } catch {
    // The host can still restore the period and filters when storage is disabled.
  }
  return null;
}

function workspace(element: HTMLElement) {
  return element.closest('[data-slot="workspace-content"]') ?? document.scrollingElement;
}

function restore(element: HTMLElement, saved: NonNullable<ReturnType<typeof readPosition>>) {
  const cells = element.querySelectorAll(`[data-plan="${CSS.escape(saved.plan)}"] a`);
  const links = [...cells].filter((node) => node instanceof HTMLAnchorElement);
  const target = links.find((link) => focusHint(link) === saved.hint) ?? links[0];
  const content = workspace(element);
  if (content) {
    content.scrollTop = saved.pageTop;
  }
  element.scrollTop = saved.top;
  element.scrollLeft = saved.left;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function useOverviewNavigation(options: {
  plans: OverviewSummary[];
  columns: OverviewPlan[];
  column?: string;
  initialRows?: ComparisonRow[];
  onColumn: (id: string) => void;
}) {
  const { plans, columns, column, onColumn } = options;
  const [rows, setRows] = useState(() => {
    const initial = { ...defaults };
    if (options.initialRows) {
      for (const row of rowKeys) {
        initial[row] = options.initialRows.includes(row);
      }
    }
    return initial;
  });
  const [selected, setSelected] = useState<string>();
  const [compact, setCompact] = useState(false);
  const viewport = useRef<HTMLElement>(null);
  const pending = useRef<ReturnType<typeof readPosition>>(null);
  const size = compact ? 1 : overviewPageSize;
  const first = Math.max(
    0,
    plans.findIndex((plan) => plan.id === columns[0]?.id),
  );
  const active =
    columns.find((plan) => plan.id === selected) ?? columns.find((plan) => plan.id === column);
  const offset = compact && active ? columns.indexOf(active) : 0;
  const visible = columns.slice(offset, offset + size);
  const start = first + offset;

  useLayoutEffect(() => {
    const element = viewport.current;
    const header = element?.querySelector('thead');
    let initial = true;
    const observer = new ResizeObserver(() => {
      if (!element) {
        return;
      }
      const saved = initial && readPosition();
      initial = false;
      if (saved && columns.some((plan) => plan.id === saved.plan)) {
        pending.current = saved;
        setRows(saved.rows);
        setSelected(saved.plan);
      }
      const rem = Number(getComputedStyle(document.documentElement).fontSize.replace('px', ''));
      setCompact(element.clientWidth < 34 * rem);
      if (header) {
        // Keep long titles and schedules in the flow on short or zoomed screens.
        const tall = header.offsetHeight > element.clientHeight / 2;
        header.toggleAttribute('data-pin-dates', tall);
        const [firstRow] = header.rows;
        const pinFirst = tall && firstRow && firstRow.offsetHeight <= element.clientHeight / 2;
        firstRow?.toggleAttribute('data-sticky', Boolean(pinFirst));
        const pinned = pinFirst ? firstRow : header;
        element.style.scrollPaddingTop = tall && !pinFirst ? '0px' : `${pinned.offsetHeight}px`;
      }
    });
    if (element) {
      observer.observe(element);
    }
    if (header) {
      observer.observe(header);
    }
    return () => {
      observer.disconnect();
    };
  }, [columns]);

  useLayoutEffect(() => {
    const saved = pending.current;
    const element = viewport.current;
    if (element && saved && saved.plan === selected && saved.rows === rows) {
      pending.current = null;
      restore(element, saved);
    }
  }, [rows, selected]);

  function handleCapture(event: React.MouseEvent<HTMLElement>) {
    const target = event.target instanceof Element && event.target.closest('a');
    const plan = target && target.closest<HTMLElement>('[data-plan]')?.dataset.plan;
    if (!target || !plan || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const element = event.currentTarget;
    const changes = rowKeys.filter((name) => defaults[name] !== rows[name]);
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          plan,
          hint: focusHint(target),
          changes,
          top: element.scrollTop,
          left: element.scrollLeft,
          pageTop: workspace(element)?.scrollTop ?? 0,
        }),
      );
    } catch {
      // Navigation must work without session storage.
    }
  }

  return {
    rows,
    handleRows: setRows,
    handleToggle: (row: keyof RowSettings) => {
      setRows({ ...rows, [row]: !rows[row] });
    },
    viewport,
    handleCapture,
    compact,
    start,
    size,
    visible,
    move(direction: -1 | 1) {
      const target = plans[start + direction * size];
      if (!target) {
        return;
      }
      if (columns.some((plan) => plan.id === target.id)) {
        setSelected(target.id);
      } else {
        onColumn(target.id);
      }
      if (viewport.current) {
        viewport.current.scrollLeft = 0;
      }
    },
  };
}

export type OverviewNavigation = ReturnType<typeof useOverviewNavigation>;
