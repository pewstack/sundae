import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { cn } from '@sundae/design-system/lib/utils';
import { MoveHorizontalIcon, UserPlusIcon } from 'lucide-react';
import { createContext, use, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  MatrixAction,
  MatrixReview,
  MatrixSelection,
  OverviewRole,
  PlannerResult,
  SelectablePlan,
} from '../../contracts';
import { planTarget } from '../../contracts';
import { slotClock } from '../../Schedule';

type Source = { plan: SelectablePlan; role: OverviewRole; label: string };
type Request = {
  input: MatrixSelection;
  title: string;
  origin?: string;
  trigger?: HTMLButtonElement | null;
};
type Preview = Request & { review?: MatrixReview; error?: Exclude<PlannerResult, 'ok'> };
type Editor = {
  plans: SelectablePlan[];
  source?: Source;
  dragging: boolean;
  pick: (source?: Source, dragging?: boolean) => void;
  review: (request: Request) => void;
};

export const MatrixContext = createContext<Editor | null>(null);

function Seat(props: {
  seat: MatrixReview['seats'][number];
  direct: boolean;
  userId: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations('Planner');
  const { seat, direct, userId } = props;
  const person = direct ? seat.candidates.find((row) => row.userId === userId) : seat.candidates[0];
  return (
    <li className="grid min-w-0 gap-1 py-2">
      <strong>{[seat.date, seat.title, seat.role].filter(Boolean).join(' · ')}</strong>
      {seat.times.length > 0 && (
        <span className="text-caption text-subtle-foreground">
          {seat.times.map((slot) => `${t(slot.kind)} ${slotClock(slot, seat.date)}`).join(' · ')} ·{' '}
          {seat.timezone}
        </span>
      )}
      {seat.gap && <span className="text-warning">{t(seat.gap)}</span>}
      {!seat.gap && direct && (
        <Field label={t('find_volunteer')}>
          <NativeSelect
            value={userId}
            onChange={(event) => {
              props.onChange(event.target.value);
            }}
          >
            <NativeSelectOption value="">{t('choose_person')}</NativeSelectOption>
            {seat.candidates.map((candidate) => (
              <NativeSelectOption key={candidate.userId} value={candidate.userId}>
                {candidate.name || t('unnamed')} · {t('auto_load', { count: candidate.workload })}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {!direct && person && <span>{person.name || t('unnamed')}</span>}
      {person?.preferences?.map((key) => (
        <Alert key={key} variant="warning">
          {t(key)}
        </Alert>
      ))}
    </li>
  );
}

function Confirmation(props: {
  preview: Preview;
  busy: boolean;
  onClose: () => void;
  onSave: (userId?: string) => void;
}) {
  const t = useTranslations('Planner');
  const { input, review, origin, title, error } = props.preview;
  const [userId, setUserId] = useState('');
  const direct = input.type === 'cell' && !input.sourceId;
  const assignLabel = direct ? 'assign' : 'apply_rotation';
  const count = review?.seats.filter((row) => row.candidates.length).length ?? 0;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !props.busy) {
          props.onClose();
        }
      }}
    >
      <DialogContent
        data-private=""
        className="min-w-0 wrap-anywhere sm:max-w-xl"
        onCloseAutoFocus={(event) => {
          if (props.preview.trigger?.isConnected) {
            event.preventDefault();
            props.preview.trigger.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('matrix_hint')}</DialogDescription>
        </DialogHeader>
        {origin && <strong>{t('matrix_origin', { origin })}</strong>}
        {error && (
          <Alert variant="warning">
            {t(error === 'conflict' || error === 'schedule_locked' ? 'schedule_changed' : error)}
          </Alert>
        )}
        {review && (
          <>
            {input.type === 'lineup' && (
              <output>{t('matrix_summary', { count, gaps: review.seats.length - count })}</output>
            )}
            <ul className="max-h-[45dvh] min-w-0 divide-y divide-border overflow-auto px-1">
              {review.seats.map((seat, index) => (
                <Seat
                  key={index}
                  seat={seat}
                  direct={direct}
                  userId={userId}
                  onChange={setUserId}
                />
              ))}
            </ul>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={props.busy} onClick={props.onClose}>
            {t('close')}
          </Button>
          <Button
            loading={props.busy}
            disabled={props.busy || !count || (direct && !userId)}
            onClick={() => {
              props.onSave(userId || undefined);
            }}
          >
            {t(origin ? 'matrix_move' : assignLabel)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MatrixEditor(props: {
  plans: SelectablePlan[];
  action?: MatrixAction;
  children: React.ReactNode;
}): React.ReactNode {
  const t = useTranslations('Planner');
  const [picked, setPicked] = useState<Source>();
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const { action, plans } = props;
  if (!action) {
    return props.children;
  }
  const source =
    picked &&
    plans.some(
      (plan) =>
        plan.id === picked.plan.id && plan.selection.version === picked.plan.selection.version,
    )
      ? picked
      : undefined;
  function pick(next?: Source, drag = false) {
    setPicked(next);
    setDragging(drag);
    if (!drag) {
      setSaved(false);
    }
  }

  async function submit(request: Request, approval?: Parameters<MatrixAction>[1]) {
    if (busy || !action) {
      return;
    }
    pick();
    setBusy(true);
    setPreview(request);
    const result = await action(request.input, approval).catch(() => 'failed' as const);
    setBusy(false);
    if (result === 'ok') {
      setPreview(undefined);
      setSaved(true);
    } else {
      setPreview(
        typeof result === 'string'
          ? { ...request, review: undefined, error: result }
          : { ...request, review: result },
      );
    }
  }

  return (
    // oxlint-disable-next-line react/jsx-no-constructed-context-values -- React Compiler memoizes the shared controls.
    <MatrixContext value={{ plans, source, dragging, pick, review: submit }}>
      {source && !dragging && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-accent px-3 py-1">
          <output>{t('matrix_pick', { origin: source.label })}</output>
          <Button
            variant="outline"
            onClick={() => {
              pick();
            }}
          >
            {t('matrix_cancel')}
          </Button>
        </div>
      )}
      {saved && <output className="text-label text-primary">{t('rotation_saved')}</output>}
      {props.children}
      {preview && (
        <Confirmation
          preview={preview}
          busy={busy}
          onClose={() => {
            setPreview(undefined);
          }}
          onSave={(userId) => {
            if (preview.review) {
              void submit(preview, { fingerprint: preview.review.fingerprint, userId });
            }
          }}
        />
      )}
    </MatrixContext>
  );
}

export function StaffingCell(props: {
  planId: string;
  role: OverviewRole;
  details: string;
  children: React.ReactNode;
}): React.ReactNode {
  const editor = use(MatrixContext);
  const trigger = useRef<HTMLButtonElement>(null);
  const t = useTranslations('Planner');
  const { role, children } = props;
  const plan = editor?.plans.find((row) => row.id === props.planId);
  if (!editor || !role.editable || !plan) {
    return children;
  }
  const { source, pick, review } = editor;
  const label = [role.volunteerName, plan.date, plan.title || plan.service, props.details]
    .filter(Boolean)
    .join(' · ');
  const origin = { plan, role, label };
  const movable = role.status === 'assigned';
  const destination = !movable && source && plan.id !== source.plan.id;
  const place = source ? 'matrix_here' : 'assign';
  const action = movable ? 'matrix_move' : place;
  function open() {
    if (movable) {
      pick(source?.role.id === role.id ? undefined : origin);
    } else if (plan && (!source || destination)) {
      review({
        title: t(source ? 'matrix_move' : 'assign'),
        origin: source?.label,
        trigger: trigger.current,
        input: {
          type: 'cell',
          positionId: role.id,
          sourceId: source?.role.id,
          plans: source ? [planTarget(source.plan), planTarget(plan)] : [planTarget(plan)],
        },
      });
    }
  }
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-1 rounded-sm',
        destination && 'bg-accent ring-1 ring-primary',
      )}
      onDragStart={(event) => {
        if (movable) {
          event.dataTransfer.clearData();
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('application/x-planner-move', 'move');
          pick(origin, true);
        }
      }}
      onDragEnd={() => {
        if (movable) {
          pick();
        }
      }}
      onDragOver={(event) => {
        if (destination && editor.dragging) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
        }
      }}
      onDrop={(event) => {
        if (destination && editor.dragging) {
          event.preventDefault();
          open();
        }
      }}
    >
      <div className="min-w-0 flex-1 basis-16">{children}</div>
      <Button
        size="icon"
        variant={destination ? 'default' : 'ghost'}
        className={movable ? 'cursor-grab' : undefined}
        aria-label={`${t(action)} · ${label}`}
        aria-pressed={movable ? source?.role.id === role.id : undefined}
        title={t(action)}
        disabled={Boolean(source && !movable && !destination)}
        ref={trigger}
        draggable={movable}
        onClick={open}
      >
        {movable || source ? (
          <MoveHorizontalIcon aria-hidden="true" />
        ) : (
          <UserPlusIcon aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
