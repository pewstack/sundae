import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  OrderItem,
  Plan,
  PlannerActions,
  PlannerChange,
  PlannerResult,
  Volunteer,
} from '../../contracts';
import {
  includesService,
  maxItems,
  moveItem,
  orderedItems,
  withoutChartDetails,
} from '../../Order';
import type { OrderDraft } from './OrderDraft';
import {
  dirtyDraft,
  hideDraftChart,
  itemDraft,
  proposal,
  reapply,
  restoreDraftChart,
} from './OrderDraft';
import { useOrderNavigation } from './OrderGuard';

type OrderRequest = Extract<PlannerChange, { type: 'order' | 'importCollection' }>;
type Feedback = { message: string; focus?: string; restoreScroll?: () => void };
type Confirmation = { removal?: string; proceed: () => void };

function focusRow(id: string) {
  const button =
    document.querySelector<HTMLElement>(`#${CSS.escape(id)}`) ??
    document.querySelector<HTMLElement>('#add-item');
  button?.focus({ preventScroll: true });
  button?.scrollIntoView({ block: 'nearest' });
}

function captureScroll() {
  const workspace = document
    .querySelector('[data-order-editor]')
    ?.closest('[data-slot="workspace-content"]');
  const top = workspace?.scrollTop;
  const y = window.scrollY;
  return () => {
    if (workspace && top !== undefined) {
      workspace.scrollTop = top;
    }
    window.scrollTo({ top: y });
  };
}

function origin(draft: OrderDraft) {
  if (draft.type === 'target') {
    return 'edit-target';
  }
  return draft.adding ? 'add-item' : `edit-${draft.item.id}`;
}

function useLinkedItem(options: {
  itemId?: string;
  plan: Plan;
  serviceId?: string;
  invalidService: boolean;
  enabled: boolean;
  onEdit: (item: OrderItem) => void;
}) {
  const { itemId, serviceId, plan, invalidService, enabled, onEdit } = options;
  const [missing, setMissing] = useState(false);
  const consumed = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (consumed.current === itemId) {
      return;
    }
    consumed.current = itemId;
    const target = plan.order.items.find(
      (row) =>
        row.id === itemId && !invalidService && (!serviceId || includesService(row, serviceId)),
    );
    setMissing(Boolean(itemId && !target));
    if (target) {
      if (enabled) {
        onEdit(target);
      } else {
        focusRow(`order-row-${target.id}`);
      }
    }
  }, [enabled, invalidService, itemId, onEdit, plan, serviceId]);
  return missing;
}

type EditorOptions = {
  plan: Plan;
  canEdit: boolean;
  music: boolean;
  members?: Volunteer[];
  modal?: boolean;
  itemId?: string;
  serviceId?: string;
  invalidService: boolean;
  onSave: PlannerActions['change'];
};

function localPreview(options: { plan: Plan; draft?: OrderDraft; error?: PlannerResult }) {
  const { plan, draft, error } = options;
  const proposed = draft && proposal(plan, draft);
  const stale = Boolean(
    draft && (plan.archived || draft.version !== plan.version || error === 'conflict'),
  );
  const order = !stale && proposed?.order;
  return { proposed, stale, preview: order ? { ...plan, order } : plan };
}

function useOrderWrite(options: {
  plan: Plan;
  enabled: boolean;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const { plan, enabled } = options;
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ version: number; feedback: Feedback }>();
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const [feedback, setFeedback] = useState<Feedback>();
  const pending = saving || Boolean(saved);
  const writing = useRef(false);
  useLayoutEffect(() => {
    if (feedback?.focus) {
      feedback.restoreScroll?.();
      focusRow(feedback.focus);
    }
  }, [feedback]);

  async function submit(change: OrderRequest, result: Feedback): Promise<PlannerResult> {
    if (writing.current || pending) {
      return 'conflict';
    }
    if (!enabled || change.version !== plan.version) {
      setError('conflict');
      return 'conflict';
    }
    writing.current = true;
    setSaving(true);
    setFeedback(undefined);
    setError(undefined);
    const status = await options.onSave(change);
    writing.current = false;
    setSaving(false);
    if (status === 'ok') {
      setSaved({ version: change.version, feedback: result });
    } else {
      setError(status);
    }
    return status;
  }

  const progress = saving ? t('saving_order') : t('refreshing_order');
  return {
    pending,
    saved,
    error,
    setError,
    setFeedback,
    submit,
    message: pending ? progress : feedback?.message,
    clearSaved: () => {
      setSaved(undefined);
    },
  };
}

export function useOrderEditor(options: EditorOptions) {
  const t = useTranslations('Planner');
  const { plan, canEdit, music } = options;
  const enabled = canEdit && !plan.archived;
  const [draft, setDraft] = useState<OrderDraft>();
  const dirty = dirtyDraft(draft);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const { pending, saved, clearSaved, error, setError, setFeedback, submit, message } =
    useOrderWrite({ plan, enabled, onSave: options.onSave });
  const [access, setAccess] = useState({ enabled, music });
  const scroll = useRef<() => void>(undefined);

  if (access.music !== music || access.enabled !== enabled) {
    setAccess({ enabled, music });
    setConfirmation(undefined);
    if (access.music !== music && draft?.type === 'item') {
      setDraft(music ? restoreDraftChart(draft, plan) : hideDraftChart(draft));
    }
  }
  // Archiving suspends writes, but an editor can still review or discard unsaved work.
  if ((!canEdit || (plan.archived && !dirty)) && (draft ?? confirmation)) {
    setDraft(undefined);
    setConfirmation(undefined);
    setError(undefined);
  }
  // An action can resolve on either side of the refreshed server render.
  if (saved && plan.version > saved.version) {
    clearSaved();
    setDraft(undefined);
    setFeedback(saved.feedback);
  }
  function leave(action: () => void) {
    if (pending) {
      return;
    }
    function proceed() {
      setDraft(undefined);
      setError(undefined);
      setFeedback(undefined);
      action();
    }
    if (dirty) {
      setConfirmation({ proceed });
    } else {
      proceed();
    }
  }

  function returnTo(source: OrderDraft, status: string): Feedback {
    return { message: status, focus: origin(source), restoreScroll: scroll.current };
  }

  function open(next: OrderDraft) {
    scroll.current = options.modal ? captureScroll() : undefined;
    setDraft(next);
  }

  function close() {
    if (draft) {
      leave(() => {
        setFeedback(returnTo(draft, ''));
      });
    }
  }
  useOrderNavigation({
    active: pending || Boolean(draft),
    guardLinks: dirty || pending,
    leave,
    onClose: close,
  });

  function edit(item?: OrderItem) {
    if (draft?.type === 'item' && draft.item.id === item?.id) {
      document.querySelector<HTMLElement>('#order-editor-title')?.focus();
      return;
    }
    leave(() => {
      open(itemDraft(plan.version, item));
    });
  }
  const missing = useLinkedItem({ ...options, enabled, onEdit: edit });

  function saveRows(items: OrderItem[], result: Feedback) {
    void submit(
      {
        type: 'order',
        id: plan.id,
        version: plan.version,
        order: { ...plan.order, items },
      },
      result,
    );
  }

  function move(from: string, to: string) {
    const next = moveItem(plan.order.items, { from, to });
    const moved = next.find((item) => item.id === from);
    if (!moved || next === plan.order.items) {
      return;
    }
    leave(() => {
      saveRows(next, {
        focus: `edit-${from}`,
        message: t('moved', {
          name: moved.title || t('placeholder'),
          position: orderedItems(next).indexOf(moved) + 1,
        }),
      });
    });
  }

  function repeat(row: OrderItem) {
    const { items } = plan.order;
    const index = items.findIndex((entry) => entry.id === row.id);
    const item = items[index];
    if (!item || items.length >= maxItems) {
      return;
    }
    leave(() => {
      const member = options.members?.find((person) => person.userId === item.memberId);
      const copy = {
        ...(music ? item : withoutChartDetails(item)),
        id: crypto.randomUUID(),
        placement: undefined,
        revisionId: music ? item.revisionId : undefined,
        memberId: member?.userId,
        leader: item.memberId ? (member?.name ?? '') : item.leader,
      };
      saveRows(items.toSpliced(index + 1, 0, copy), {
        message: t('repeated_item', { name: item.title || t('placeholder') }),
        focus: `edit-${copy.id}`,
      });
    });
  }

  function remove(row: OrderItem) {
    const items = orderedItems(plan.order.items);
    const index = items.findIndex((entry) => entry.id === row.id);
    const item = items[index];
    if (!item) {
      return;
    }
    const name = item.title || t('placeholder');
    leave(() => {
      setConfirmation({
        removal: name,
        proceed: () => {
          const next = items.toSpliced(index, 1);
          const neighbor = next[index] ?? next[index - 1];
          saveRows(next, {
            message: t('removed_item', { name }),
            focus: neighbor ? `edit-${neighbor.id}` : 'add-item',
          });
        },
      });
    });
  }

  const { proposed, stale, preview } = localPreview({ plan, draft, error });
  return {
    draft,
    pending,
    dirty,
    stale,
    missing,
    error,
    confirmation,
    proposed,
    preview,
    message,
    editing:
      enabled && !pending
        ? { onEdit: edit, onMove: move, onRepeat: repeat, onRemove: remove }
        : undefined,
    leave,
    handleClose: close,
    handleTarget: () => {
      leave(() => {
        const initial = plan.order.targetMinutes;
        open({ type: 'target', initial, value: String(initial ?? ''), version: plan.version });
      });
    },
    update(next: OrderDraft) {
      if (enabled && !pending) {
        setDraft(next);
        if (error !== 'conflict') {
          setError(undefined);
        }
      }
    },
    answer(confirmed: boolean) {
      setConfirmation(undefined);
      if (confirmed) {
        confirmation?.proceed();
      }
    },
    handleReapply: () => {
      if (enabled && draft && plan.version > draft.version) {
        setDraft(reapply(draft, plan));
        setError(undefined);
      }
    },
    save() {
      if (draft && proposed?.order && !stale) {
        void submit(
          { type: 'order', id: plan.id, version: draft.version, order: proposed.order },
          returnTo(draft, t('saved_order')),
        );
      }
    },
    handleImport: async (change: PlannerChange) =>
      change.type === 'importCollection'
        ? await submit(change, { message: t('saved_order') })
        : ('invalid' as const),
  };
}

export type Editor = ReturnType<typeof useOrderEditor>;
