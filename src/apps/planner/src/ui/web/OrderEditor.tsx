import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Dialog, DialogContent, DialogTitle } from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { ListIcon, MusicIcon, PlusIcon, TimerIcon, XIcon } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { LeaderChoice, MusicActions, OrderItem, Plan, Volunteer } from '../../contracts';
import { durationLabel, includesService, maxItems } from '../../Order';
import { slotClock } from '../../Schedule';
import { ItemFields } from './ItemFields';
import { ImportCollection } from './MusicDialog';
import type { OrderDraft, Proposal } from './OrderDraft';
import { keepLatestChart } from './OrderDraft';
import type { OrderTimes } from './OrderTimes';
import { PlannerConfirmation } from './PlannerGuard';
import type { Editor } from './useOrderEditor';

export function OrderTools(props: { plan: Plan; editor: Editor; music?: MusicActions }) {
  const t = useTranslations('Planner');
  const { editor, plan } = props;
  return (
    <>
      <Button
        id="edit-target"
        size="icon"
        variant="outline"
        title={t('edit_target')}
        aria-label={t('edit_target')}
        disabled={editor.pending}
        onClick={editor.handleTarget}
      >
        <TimerIcon aria-hidden="true" />
      </Button>
      {props.music && (
        <ImportCollection
          plan={plan}
          music={props.music}
          leave={editor.leave}
          disabled={editor.pending}
          onSave={editor.handleImport}
        />
      )}
      <Button
        id="add-item"
        variant={editor.draft ? 'outline' : 'default'}
        disabled={!editor.editing || plan.order.items.length >= maxItems}
        onClick={() => {
          editor.editing?.onEdit();
        }}
      >
        <PlusIcon aria-hidden="true" />
        {t('add_item')}
      </Button>
    </>
  );
}

export function OrderStatus(props: { editor: Editor; onRefresh: () => void }) {
  const t = useTranslations('Planner');
  const { editor } = props;
  return (
    <div className="print:hidden">
      {editor.missing && <Alert variant="warning">{t('missing_item')}</Alert>}
      {!editor.draft && editor.error && (
        <Alert variant="destructive">
          {t(editor.error === 'conflict' ? 'version_changed' : editor.error)}
          <Button variant="outline" onClick={props.onRefresh}>
            {t('refresh')}
          </Button>
        </Alert>
      )}
      <output className="text-body-sm text-primary">{!editor.draft && editor.message}</output>
      {!editor.draft && editor.pending && (
        <Button variant="link" onClick={props.onRefresh}>
          {t('refresh')}
        </Button>
      )}
    </div>
  );
}

function LatestItem(props: { item: OrderItem; original: OrderItem; plan: Plan }) {
  const { item } = props;
  const t = useTranslations('Planner');
  const scope = props.plan.times
    .filter((slot) => slot.kind === 'service' && includesService(item, slot.id))
    .map((slot) => slotClock(slot));
  return (
    <div className="grid gap-1">
      <strong>{item.title || t('placeholder')}</strong>
      <p>
        {[
          t(item.kind),
          t(item.section),
          durationLabel(item.duration),
          item.key,
          item.leader,
          item.placement && t(item.placement),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p>{item.serviceIds ? t('only_at', { times: scope.join(', ') }) : t('all_future')}</p>
      {item.revisionId !== props.original.revisionId && <p>{t('revision_changed')}</p>}
      {item.sequence && (
        <p>
          {t('sequence')} · {item.sequence.map((part) => part + 1).join(' → ')}
        </p>
      )}
      {(['cue', 'transition', 'notes', 'music', 'technical', 'recording', 'resource'] as const).map(
        (field) =>
          item[field] && (
            <p key={field}>
              {t(field)} · {item[field]}
            </p>
          ),
      )}
    </div>
  );
}

function Conflict(props: {
  draft: OrderDraft;
  plan: Plan;
  music: boolean;
  restore: React.ReactNode;
  onRefresh: () => void;
  onReapply: () => void;
}) {
  const t = useTranslations('Planner');
  const { draft, plan } = props;
  const [review, setReview] = useState(false);
  if (plan.archived) {
    return (
      <Alert variant="warning">
        {t('draft_archived')}
        <div className="mt-1 flex flex-wrap gap-2">
          {props.restore}
          <Button variant="outline" onClick={props.onRefresh}>
            {t('refresh')}
          </Button>
        </div>
      </Alert>
    );
  }
  const fresh = plan.version > draft.version;
  const latest =
    draft.type === 'item' ? plan.order.items.find((row) => row.id === draft.item.id) : undefined;
  const removed = draft.type === 'item' && !draft.adding && !latest;
  const reviewKey =
    draft.type === 'item' &&
    latest?.kind === 'song' &&
    draft.item.key !== draft.initial.key &&
    keepLatestChart(draft, { latest, music: props.music });
  return (
    <Alert variant="warning">
      {t('draft_conflict')}
      {review && fresh ? (
        <>
          <strong>{t('latest_draft', { version: plan.version })}</strong>
          {draft.type === 'target' && (
            <p>
              {plan.order.targetMinutes === null
                ? t('no_target')
                : t('target', { minutes: plan.order.targetMinutes })}
            </p>
          )}
          {draft.type === 'item' && latest && (
            <LatestItem item={latest} original={draft.initial} plan={plan} />
          )}
          {removed && <p>{t('missing_item')}</p>}
          <p>{t(reviewKey ? 'reapply_key_hint' : 'reapply_hint')}</p>
          <Button variant="outline" onClick={props.onReapply}>
            {t(removed ? 'restore_as_new' : 'reapply')}
          </Button>
        </>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            setReview(true);
            if (!fresh) {
              props.onRefresh();
            }
          }}
        >
          {t('review_latest')}
        </Button>
      )}
    </Alert>
  );
}

type PanelProps = {
  editor: Editor;
  plan: Plan;
  restore: React.ReactNode;
  times: OrderTimes;
  music?: MusicActions;
  songLink?: (arrangementId: string) => string;
  members?: Volunteer[];
  leaders?: LeaderChoice[];
  modal: boolean;
  onRefresh: () => void;
};

function Timing(props: { times: OrderTimes }) {
  const t = useTranslations('Planner');
  const { runs, clock } = props.times;
  return (
    <output className="flex flex-wrap gap-x-3 text-caption text-primary" data-numeric>
      <strong>{t('preview_finish')}</strong>
      {runs.map(({ slot, total }) => (
        <span key={slot.id}>
          {slotClock(slot)} – {clock(slot, total)}
        </span>
      ))}
    </output>
  );
}

function focusTitle(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
}

function heading(draft: OrderDraft) {
  if (draft.type === 'target') {
    return { Icon: TimerIcon, label: 'edit_target' } as const;
  }
  const song = draft.item.kind === 'song';
  const edit = song ? 'edit_song' : 'edit_item';
  return { Icon: song ? MusicIcon : ListIcon, label: draft.adding ? 'add_item' : edit } as const;
}

function EditorHeading(props: { draft: OrderDraft; editor: Editor; modal: boolean }) {
  const t = useTranslations('Planner');
  const { draft, editor } = props;
  const { Icon, label } = heading(draft);
  const title = t(label);
  return (
    <div className="mb-2 grid min-w-0 gap-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
          {props.modal ? (
            <DialogTitle>{title}</DialogTitle>
          ) : (
            <h2
              id="order-editor-title"
              tabIndex={-1}
              ref={focusTitle}
              className="text-heading-3 text-heading"
            >
              {title}
            </h2>
          )}
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('close')}
          disabled={editor.pending}
          onClick={editor.handleClose}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      {draft.type === 'item' && (!draft.adding || draft.item.revisionId) && (
        <h3 className="text-heading-2 text-heading">{draft.item.title || t(draft.item.kind)}</h3>
      )}
    </div>
  );
}

function focusField(field: HTMLElement) {
  const details = field.closest('details');
  if (details) {
    details.open = true;
  }
  field.focus();
}

// The dialog portal remounts the same controls in the same order on resize.
function captureFocus(form: HTMLFormElement) {
  const active = document.activeElement;
  if (!active || !form.contains(active)) {
    return undefined;
  }
  const index = [...form.elements].indexOf(active);
  const text = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  const start = text ? active.selectionStart : null;
  const end = text ? active.selectionEnd : null;
  return (next: HTMLFormElement) => {
    const field = next.elements.item(index);
    if (!(field instanceof HTMLElement)) {
      return;
    }
    focusField(field);
    if (
      start !== null &&
      (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
    ) {
      field.setSelectionRange(start, end);
    }
  };
}

function EditorForm(
  props: PanelProps & {
    draft: OrderDraft;
    proposed: Proposal;
    restoreFocus: React.RefObject<ReturnType<typeof captureFocus>>;
    submitted: boolean;
    onSubmit: () => void;
  },
) {
  const t = useTranslations('Planner');
  const { draft, proposed, editor, plan, restoreFocus } = props;
  const form = useRef<HTMLFormElement>(null);
  const selected = draft.type === 'item' ? draft.item.id : undefined;
  useLayoutEffect(() => {
    if (selected && !props.modal) {
      document
        .querySelector(`#order-row-${CSS.escape(selected)}`)
        ?.scrollIntoView({ block: 'nearest' });
    }
    const { current } = form;
    if (!current) {
      return undefined;
    }
    restoreFocus.current?.(current);
    return () => {
      restoreFocus.current = captureFocus(current);
    };
  }, [props.modal, restoreFocus, selected]);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editor.stale || editor.pending) {
      return;
    }
    props.onSubmit();
    if (!proposed.order) {
      requestAnimationFrame(() => {
        const first = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        if (first) {
          focusField(first);
        }
      });
      return;
    }
    editor.save();
  }

  return (
    <form
      id="order-editor"
      ref={form}
      noValidate
      onSubmit={submit}
      className="@container-size grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] gap-2"
    >
      <div className="@container min-w-0 scroll-py-3 overflow-y-auto overscroll-contain px-1 py-1">
        <EditorHeading draft={draft} editor={editor} modal={props.modal} />
        <fieldset disabled={!editor.editing} className="grid min-w-0 gap-3">
          {draft.type === 'target' ? (
            <Field
              label={t('target_minutes')}
              error={proposed.invalidTarget ? t('invalid_target') : undefined}
            >
              <Input
                type="number"
                min={1}
                max={1440}
                value={draft.value}
                onChange={(event) => {
                  editor.update({ ...draft, value: event.target.value });
                }}
              />
            </Field>
          ) : (
            <ItemFields
              {...props}
              draft={draft}
              stale={editor.stale}
              services={props.times.runs.map((run) => run.slot)}
              onChange={(item) => {
                editor.update({ ...draft, item });
              }}
              onLength={(length) => {
                editor.update({ ...draft, length });
              }}
            />
          )}
        </fieldset>
      </div>
      <div className="grid min-w-0 gap-2 border-t border-border pt-2">
        <div className="grid max-h-[25cqh] min-w-0 gap-2 overflow-y-auto empty:hidden">
          {editor.pending && (
            <div>
              <output>{editor.message}</output>
              <Button variant="link" onClick={props.onRefresh}>
                {t('refresh')}
              </Button>
            </div>
          )}
          {!editor.pending && editor.stale && (
            <Conflict
              draft={draft}
              plan={plan}
              music={Boolean(props.music)}
              restore={props.restore}
              onRefresh={props.onRefresh}
              onReapply={editor.handleReapply}
            />
          )}
          {!editor.stale && editor.error && <Alert variant="destructive">{t(editor.error)}</Alert>}
          {editor.dirty && !editor.stale && proposed.order && <Timing times={props.times} />}
          {proposed.full && !editor.stale && (
            <Alert variant="warning">{t('collection_limit')}</Alert>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={editor.pending} onClick={editor.handleClose}>
            {t('cancel_edit')}
          </Button>
          <Button type="submit" disabled={editor.stale} loading={editor.pending}>
            {t('save_changes')}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function OrderEditor(props: PanelProps) {
  const restoreFocus = useRef<ReturnType<typeof captureFocus>>(undefined);
  const [submitted, setSubmitted] = useState(false);
  const { editor } = props;
  const { draft, proposed, confirmation } = editor;
  const panel = draft && proposed && (
    <EditorForm
      {...props}
      draft={draft}
      proposed={proposed}
      restoreFocus={restoreFocus}
      submitted={submitted}
      onSubmit={() => {
        setSubmitted(true);
      }}
    />
  );
  const confirm = confirmation && !confirmation.navigation && (
    <PlannerConfirmation removal={confirmation.removal} onAnswer={editor.handleAnswer} />
  );
  if (panel && props.modal) {
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) {
            editor.handleClose();
          }
        }}
      >
        <DialogContent
          data-private=""
          onCloseAutoFocus={(event) => {
            event.preventDefault();
          }}
          aria-describedby={undefined}
          className="h-dvh max-h-dvh grid-rows-[minmax(0,1fr)] overflow-hidden rounded-none sm:max-w-none sm:rounded-none [@media(height<28rem)]:py-1"
        >
          {panel}
          {confirm}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <>
      {panel && (
        <aside
          aria-labelledby="order-editor-title"
          className="sticky top-0 grid h-(--order-panel-height) w-[36%] min-w-80 shrink-0 grid-rows-[minmax(0,1fr)] self-start border-s border-border ps-4 text-body-sm print:hidden"
        >
          {panel}
        </aside>
      )}
      {confirm}
    </>
  );
}
