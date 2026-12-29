import { useLayoutEffect, useRef, useState } from 'react';
import { servicesLayout } from '../../contracts';
import type { PlannerSnapshot, PlannerView } from '../../contracts';

export type Navigate = (view: PlannerView, options?: { replace: true }) => void;

type Position = { id: string; top?: number; collapsed: string[] };
const storageKey = 'planner.listPosition';

function readPosition(id: string) {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (raw) {
      const value: unknown = JSON.parse(raw);
      if (
        value &&
        typeof value === 'object' &&
        'id' in value &&
        value.id === id &&
        'top' in value &&
        typeof value.top === 'number' &&
        'collapsed' in value &&
        Array.isArray(value.collapsed) &&
        value.collapsed.every((entry): entry is string => typeof entry === 'string')
      ) {
        return { id, top: value.top, collapsed: value.collapsed };
      }
    }
  } catch {
    // Storage can be disabled. The URL still identifies the row and its group.
  }
  return null;
}

function focusPagination(from: number, to: number) {
  const next = document.querySelector<HTMLButtonElement>('#planner-next:enabled');
  const previous = document.querySelector<HTMLButtonElement>('#planner-previous:enabled');
  const button = to > from ? (next ?? previous) : (previous ?? next);
  (button ?? document.querySelector<HTMLElement>('#planner-type'))?.focus();
}

function focusRow(id: string, top?: number) {
  const row = document.querySelector<HTMLElement>(`#plan-${CSS.escape(id)}`);
  const content = row?.closest('[data-slot="workspace-content"]');
  if (top !== undefined && content) {
    content.scrollTop = top;
  }
  (row ?? document.querySelector<HTMLElement>('#planner-type'))?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'nearest' });
}

function focusFilter(from: PlannerView, view: PlannerView) {
  if (servicesLayout(from) !== servicesLayout(view)) {
    document.querySelector<HTMLButtonElement>(`[name="services-${servicesLayout(view)}"]`)?.focus();
  } else if (from.tab !== view.tab) {
    document.querySelector<HTMLElement>('#planner-range')?.focus();
  } else if (from.search !== view.search) {
    document
      .querySelector<HTMLElement>(
        '#planner-search, #planner-search-toggle:not([aria-expanded=true])',
      )
      ?.focus();
  } else if (from.serviceTypeId !== view.serviceTypeId) {
    document.querySelector<HTMLElement>('#planner-type')?.focus();
  } else if (from.groupBy !== view.groupBy) {
    document.querySelector<HTMLElement>('#planner-group-by')?.focus();
  } else if (from.sort !== view.sort) {
    document.querySelector<HTMLElement>('#planner-date-sort')?.focus();
  } else if (from.page !== view.page) {
    focusPagination(from.page, view.page);
  }
}

function returningRow(options: { view: PlannerView; from?: PlannerView; position?: Position }) {
  const { from, view, position } = options;
  if (from?.plan) {
    return view.focusPlanId ?? position?.id ?? from.focusPlanId ?? from.plan;
  }
  return from ? undefined : view.focusPlanId;
}

// The host may remount the protected workspace for each server navigation.
export function usePlanNavigation(props: {
  view?: PlannerView;
  snapshot: PlannerSnapshot;
  onNavigate: Navigate;
}) {
  const { view, snapshot, onNavigate } = props;
  const previous = useRef<PlannerView>(undefined);
  const position = useRef<Position>(undefined);
  const [folded, setFolded] = useState<string[]>(() => {
    if (view?.plan && view.focusPlanId) {
      return readPosition(view.focusPlanId)?.collapsed ?? [];
    }
    return [];
  });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selection, setSelection] = useState<{ day: string }>();
  const pending = useRef<{ page?: number }>(undefined);
  const monthFocus = useRef<string>(undefined);
  const { calendar } = snapshot;
  const collapsed =
    selection && calendar?.day === selection.day
      ? folded.filter((id) => !calendar.agenda.some((entry) => entry.serviceTypeId === id))
      : folded;

  function open(
    target: Pick<PlannerView, 'serviceId' | 'panel' | 'positionId' | 'groupId' | 'page'> & {
      plan: string;
    },
  ) {
    if (!view) {
      return;
    }
    const content = document
      .querySelector<HTMLElement>('#planner-type')
      ?.closest('[data-slot="workspace-content"]');
    position.current = {
      id: target.plan,
      top: view.page === target.page ? content?.scrollTop : undefined,
      collapsed: collapsed.filter((id) => id !== target.groupId),
    };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(position.current));
    } catch {
      // Keep using the in-memory position for this visit.
    }
    setFolded(position.current.collapsed);
    setSelection(undefined);
    pending.current = undefined;
    setCalendarOpen(false);
    onNavigate({
      ...view,
      ...(servicesLayout(view) === 'calendar' && {
        month: calendar?.month ?? view.month,
        day: calendar?.day ?? view.day,
      }),
      focusPlanId: target.plan,
      ...target,
    });
  }

  function filter(changes: Partial<PlannerView>) {
    if (view) {
      pending.current = undefined;
      monthFocus.current = undefined;
      setSelection(undefined);
      onNavigate({ ...view, page: 0, groupId: undefined, focusPlanId: undefined, ...changes });
    }
  }

  function selectDay(day: string) {
    if (!view) {
      return;
    }
    pending.current = {};
    monthFocus.current = undefined;
    setSelection({ day });
    if (day === view.day && day.startsWith(view.month ?? '')) {
      return;
    }
    onNavigate({
      ...view,
      day,
      month: day.slice(0, 7),
      groupId: undefined,
      focusPlanId: undefined,
    });
  }

  function changeMonth(month: string, focus: string) {
    if (view) {
      pending.current = undefined;
      setSelection(undefined);
      monthFocus.current = focus;
      onNavigate({ ...view, month, day: calendar?.day }, { replace: true });
    }
  }

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = view;
    if (!view) {
      return;
    }
    if (view.plan) {
      if (from && from.plan !== view.plan && !view.itemId) {
        document.querySelector<HTMLElement>('#planner-back')?.focus();
      }
      return;
    }
    const id = returningRow({ view, from, position: position.current });
    if (id) {
      const saved = position.current?.id === id ? position.current : readPosition(id);
      position.current = undefined;
      focusRow(id, saved?.top);
    } else if (monthFocus.current && calendar?.month === view.month) {
      document.querySelector<HTMLElement>(`#${monthFocus.current}`)?.focus();
      monthFocus.current = undefined;
    } else if (from && !pending.current) {
      focusFilter(from, view);
    }
  }, [calendar, view]);

  // Only an explicit day selection can jump pages. A filter change or browser
  // history navigation may return the same agenda alongside another list page.
  useLayoutEffect(() => {
    if (
      !pending.current ||
      !selection ||
      !view ||
      view.day !== selection.day ||
      calendar?.day !== selection.day
    ) {
      return;
    }
    const [first] = calendar.agenda;
    if (first && first.page !== view.page) {
      if (pending.current.page !== first.page) {
        pending.current.page = first.page;
        onNavigate({ ...view, page: first.page }, { replace: true });
      }
      return;
    }
    pending.current = undefined;
    if (first && !calendarOpen) {
      focusRow(first.planId);
    } else {
      document.querySelector<HTMLElement>(`#planner-day-${calendar.day}`)?.focus();
    }
  }, [calendar, calendarOpen, onNavigate, selection, view]);

  return {
    open,
    filter,
    calendarOpen,
    setCalendarOpen,
    selectDay,
    changeMonth,
    collapsed,
    toggle(id: string) {
      pending.current = undefined;
      setSelection(undefined);
      setFolded(
        collapsed.includes(id) ? collapsed.filter((entry) => entry !== id) : [...collapsed, id],
      );
    },
  };
}

export type PlanNavigation = ReturnType<typeof usePlanNavigation>;
