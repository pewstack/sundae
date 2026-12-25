import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { WorkspaceColumns } from '@sundae/design-system/components/workspace';
import { ArrowRightIcon, CalendarPlusIcon, ChevronLeftIcon, PlusIcon } from 'lucide-react';
import { createContext, use, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { servicesLayout } from '../../contracts';
import type {
  BatchReview,
  DraftOptions,
  DraftRequest,
  Period,
  PlanEdit,
  PlannerActions,
  PlannerResult,
  PlannerSnapshot,
  PlannerView,
  Recurrence,
  ServiceType,
} from '../../contracts';
import { validTimes } from '../../Schedule';
import { DraftPreview } from './DraftPreview';
import { DraftSources } from './DraftSources';
import { PlanNotes, PlanSchedule, PlanTopics } from './PlanFields';
import { GuardedActivity, useDialogGuard } from './PlannerGuard';
import { batchInput, RepeatFields, ReviewDates } from './ReviewDates';

type Start = DraftRequest & { multiple?: boolean; trigger: string };
const Creation = createContext<((start: Start) => void) | undefined>(undefined);

export function useNewPlan() {
  return use(Creation);
}

export function initialPlanDay(view: PlannerView, snapshot: PlannerSnapshot) {
  return view.day ?? (servicesLayout(view) === 'calendar' ? snapshot.calendar?.day : undefined);
}

export function NewPlan(props: {
  initial: ServiceType;
  day?: string;
  compact?: boolean;
  multiple?: boolean;
}) {
  const t = useTranslations('Planner');
  const start = useNewPlan();
  const id = props.compact ? `new-${props.initial.id}` : 'new-plan';
  const label = t('new_named_plan', { name: props.initial.name });
  const repeat = t('repeat_plans');
  function open() {
    start?.({
      serviceTypeId: props.initial.id,
      day: props.day,
      multiple: props.multiple,
      source: props.multiple ? { kind: 'blank' } : undefined,
      trigger: props.multiple ? 'new-series' : id,
    });
  }
  if (props.multiple) {
    return (
      <Button
        id="new-series"
        variant="outline"
        className="@max-sm:size-11 @max-sm:p-0 @sm:@max-xl:min-h-11 @sm:@max-xl:flex-1 @sm:@max-xl:px-1"
        aria-label={repeat}
        title={repeat}
        onClick={open}
      >
        <CalendarPlusIcon aria-hidden="true" />
        <span className="@max-sm:hidden">{repeat}</span>
      </Button>
    );
  }
  return props.compact ? (
    <Button id={id} size="icon" variant="ghost" aria-label={label} title={label} onClick={open}>
      <PlusIcon aria-hidden="true" />
    </Button>
  ) : (
    <Button id={id} onClick={open}>
      <PlusIcon aria-hidden="true" />
      {t('new_plan')}
    </Button>
  );
}

type Actions = {
  types: ServiceType[];
  draft?: PlannerActions['draft'];
  onRepeat?: PlannerActions['repeat'];
  onSave?: PlannerActions['change'];
  onPeriod: (period: Period) => void;
  onRevoke?: () => void;
};

type Selection = {
  start: Start;
  options?: DraftOptions;
  plan?: PlanEdit;
  loading?: boolean;
  failed?: boolean;
};

// Retain deliberate edits, while changing inherited values with the selected source.
function applyDefaults(selection: Selection | undefined, next: PlanEdit) {
  const previous = selection?.options?.preview;
  const edit = selection?.plan;
  if (!edit || !previous || typeof previous === 'string') {
    return next;
  }
  const plan = { ...next };
  for (const key of [
    'date',
    'title',
    'venue',
    'timezone',
    'series',
    'season',
    'theme',
    'speaker',
    'worshipLeader',
    'notes',
    'scripture',
  ] as const) {
    if (edit[key] !== previous.plan[key]) {
      plan[key] = edit[key] ?? '';
    }
  }
  if (
    edit.times !== previous.plan.times &&
    JSON.stringify(next.times) === JSON.stringify(previous.plan.times)
  ) {
    plan.times = edit.times;
  } else if (
    selection.options?.source.kind === 'blank' &&
    edit.times !== previous.plan.times &&
    next.serviceTypeId !== edit.serviceTypeId
  ) {
    plan.times = edit.times.map((slot) =>
      slot.id === previous.plan.times[0]?.id && slot.time === previous.plan.times[0].time
        ? { ...slot, time: next.times[0]?.time ?? slot.time }
        : slot,
    );
  }
  return plan;
}

function useDraftSelection(props: Actions) {
  const [selection, setSelection] = useState<Selection>();
  const requests = useRef(0);

  function close() {
    requests.current += 1;
    setSelection(undefined);
    if (selection) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>(`#${CSS.escape(selection.start.trigger)}`)?.focus();
      });
    }
  }

  async function load(start: Start) {
    requests.current += 1;
    const { current } = requests;
    setSelection({ ...selection, start, loading: true });
    const options = await props
      .draft?.({
        serviceTypeId: start.serviceTypeId,
        day: start.day === '' ? undefined : start.day,
        source: start.source,
        refresh: start.refresh,
      })
      .catch(() => 'failed' as const);
    if (current !== requests.current) {
      return;
    }
    if (!options) {
      props.onRevoke?.();
      return;
    }
    if (options === 'failed') {
      setSelection({
        ...selection,
        start: selection?.start ?? start,
        failed: true,
        loading: false,
      });
      return;
    }
    const { preview } = options;
    setSelection({
      start,
      options,
      plan: typeof preview === 'string' ? undefined : applyDefaults(selection, preview.plan),
    });
  }

  function edit(plan: PlanEdit) {
    if (selection) {
      setSelection({ ...selection, plan });
    }
  }
  return { selection, load, close, edit };
}

function focusBack(button: HTMLButtonElement | null) {
  button?.focus();
  button?.scrollIntoView({ block: 'start' });
}

type Range = Pick<Recurrence, 'weeks' | 'end' | 'lessons'>;

function draftRule(selection: Selection, range: Range) {
  const { options, plan } = selection;
  if (!options || !plan || typeof options.preview === 'string') {
    return null;
  }
  const { source, preview } = options;
  return {
    type: 'repeat' as const,
    ...range,
    first: plan.date,
    serviceTypeId: plan.serviceTypeId,
    series: plan.series ?? '',
    season: plan.season ?? '',
    draft: { plan, basis: { source, fingerprint: preview.fingerprint } },
  };
}

function sameDate(options: DraftOptions, plan: PlanEdit) {
  const { source } = options;
  return (
    source.kind === 'previous' &&
    options.plans.find((row) => row.id === source.id)?.date === plan.date
  );
}

type Fields = {
  selection: Selection;
  rule: Recurrence | null;
  multiple: boolean;
  onEdit: (plan: PlanEdit) => void;
  onRange: (rule: Recurrence) => void;
  onLoad: (start: Start) => void;
  types: ServiceType[];
};

function DraftFields(props: Fields) {
  const t = useTranslations('Planner');
  const { start, options, plan, loading, failed } = props.selection;
  const { multiple, rule } = props;
  const service = props.types.find((type) => type.id === start.serviceTypeId);
  const issue = typeof options?.preview === 'string' ? options.preview : undefined;

  function select(request: DraftRequest) {
    props.onLoad({ ...start, refresh: false, ...request, day: plan?.date ?? start.day });
  }

  return (
    <>
      {options && (
        <DraftSources
          options={options}
          service={service?.name ?? ''}
          onSelect={(source) => {
            select({ serviceTypeId: start.serviceTypeId, source });
          }}
        />
      )}
      <Field label={t('service_type')}>
        <NativeSelect
          value={start.serviceTypeId}
          onChange={(event) => {
            select({ serviceTypeId: event.target.value, source: { kind: 'blank' } });
          }}
        >
          {props.types.map((type) => (
            <NativeSelectOption key={type.id} value={type.id}>
              {type.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {loading && <output>{t('loading_draft')}</output>}
      {failed && <Alert variant="destructive">{t('failed')}</Alert>}
      {issue && <Alert variant="warning">{t(issue)}</Alert>}
      {plan && rule && options && (
        <fieldset className="grid min-w-0 gap-3" disabled={loading}>
          <Field
            label={t(multiple ? 'first_date' : 'service_date')}
            error={!multiple && sameDate(options, plan) ? t('same_date') : undefined}
          >
            <Input
              type="date"
              name="date"
              required
              value={plan.date}
              onChange={(event) => {
                props.onEdit({ ...plan, date: event.target.value });
              }}
            />
          </Field>
          {multiple && (
            <>
              <RepeatFields rule={rule} onRange={props.onRange} />
              <p className="text-subtle-foreground">{t('repeat_hint')}</p>
            </>
          )}
          <Field label={t('plan_title')}>
            <Input
              name="title"
              placeholder={service?.name}
              maxLength={160}
              value={plan.title}
              onChange={(event) => {
                props.onEdit({ ...plan, title: event.target.value });
              }}
            />
          </Field>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-label text-primary">
              {t('more_details')}
            </summary>
            <div className="grid min-w-0 gap-3">
              <div className="grid gap-3 @sm:grid-cols-2">
                <PlanTopics value={plan} onChange={props.onEdit} />
              </div>
              <PlanNotes value={plan} onChange={props.onEdit} />
              <PlanSchedule value={plan} onChange={props.onEdit} />
            </div>
          </details>
        </fieldset>
      )}
      {(failed ?? issue) && (
        <Button
          variant="outline"
          onClick={() => {
            props.onLoad({ ...start, source: options?.source ?? start.source, refresh: true });
          }}
        >
          {t('refresh_source')}
        </Button>
      )}
    </>
  );
}

function SubmitDraft(props: {
  selection: Selection;
  review?: BatchReview;
  error?: Exclude<PlannerResult, 'ok'>;
  multiple: boolean;
  busy: boolean;
  onReload: () => void;
  onBack: () => void;
}) {
  const t = useTranslations('Planner');
  const { plan, options, loading } = props.selection;
  const { review, error, multiple } = props;
  if (!plan || !options || typeof options.preview === 'string' || loading) {
    return null;
  }
  const first = review?.dates.find((row) => !row.skip);
  const blocked =
    !validTimes(plan.times) || (!multiple && sameDate(options, plan)) || Boolean(review && !first);
  return (
    <DraftPreview
      plan={{ ...plan, ...review?.schedule, date: first?.date ?? plan.date }}
      multiple={multiple}
      preview={options.preview}
    >
      {error && <Alert variant="destructive">{t(error)}</Alert>}
      {error === 'conflict' && (
        <Button variant="outline" onClick={props.onReload}>
          {t('refresh_source')}
        </Button>
      )}
      {review && (
        <Button variant="outline" disabled={props.busy} onClick={props.onBack}>
          {t('edit')}
        </Button>
      )}
      <Button type="submit" disabled={blocked} loading={props.busy} className="w-full">
        {multiple ? t(review ? 'create_drafts' : 'review_dates') : t('create_draft')}
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    </DraftPreview>
  );
}

type EditorProps = Actions & {
  selection: Selection;
  onLoad: (start: Start) => void;
  onEdit: (plan: PlanEdit) => void;
  onClose: () => void;
};

function DraftEditor(props: EditorProps) {
  const t = useTranslations('Planner');
  const { start, options, plan, loading } = props.selection;
  const [multiple, setMultiple] = useState(Boolean(start.multiple));
  const [range, setRange] = useState<Range>({ weeks: 1, end: { count: 4 } });
  const [review, setReview] = useState<BatchReview>();
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const guard = useDialogGuard(props.onClose);
  const busy = guard.pending;
  const rule = draftRule(props.selection, range);

  function edit(next: PlanEdit) {
    guard.markDirty();
    setError(undefined);
    props.onEdit(next);
  }

  function update(next: Recurrence) {
    guard.markDirty();
    setError(undefined);
    setRange({ weeks: next.weeks, end: next.end, lessons: next.lessons });
  }

  function back() {
    setReview(undefined);
    setError(undefined);
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || loading || !rule || !validTimes(rule.draft.plan.times)) {
      return;
    }
    setError(undefined);
    const request = multiple
      ? props.onRepeat?.(batchInput(rule, review), review?.fingerprint)
      : props.onSave?.({ type: 'plan', ...rule.draft });
    if (!request) {
      return;
    }
    const result = await guard.submit(request.catch(() => 'failed' as const));
    if (typeof result === 'object') {
      setReview(result);
    } else if (result === 'ok') {
      props.onClose();
      if (multiple) {
        props.onPeriod({
          serviceTypeId: rule.serviceTypeId,
          from: rule.first,
          to: review?.dates.at(-1)?.date ?? rule.first,
        });
      }
    } else {
      if (result === 'unavailable') {
        props.onRevoke?.();
      }
      setError(result);
    }
  }

  function handleEscape(event: React.KeyboardEvent) {
    if (event.key === 'Escape' && !event.defaultPrevented && !busy) {
      guard.dismiss();
    }
  }

  const tab = multiple ? 'multiple' : 'one';
  return (
    <form
      data-private=""
      aria-label={t('new_plan')}
      data-unsaved={guard.dirty}
      className="@container/draft grid min-w-0 gap-3 pb-6 wrap-anywhere"
      onSubmit={submit}
    >
      {guard.confirmation}
      <header className="grid justify-items-start gap-1">
        <Button
          ref={focusBack}
          onKeyDown={handleEscape}
          variant="link"
          className="-ms-1 px-1"
          disabled={busy}
          onClick={() => {
            guard.dismiss();
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
          {t(start.trigger.startsWith('template-') ? 'templates' : 'services')}
        </Button>
        <h1 className="text-heading-1 text-heading">{t('new_plan')}</h1>
        <p className="text-secondary-foreground">{t('new_plan_hint')}</p>
      </header>
      <Tabs
        value={tab}
        onKeyDown={handleEscape}
        onValueChange={(value) => {
          setMultiple(value === 'multiple');
          back();
        }}
      >
        <div className="border-b border-border">
          <TabsList aria-label={t('new_plan')} className="max-w-full px-1 @sm/draft:gap-8">
            <TabsTrigger disabled={busy} value="one">
              {t('one_date')}
            </TabsTrigger>
            <TabsTrigger disabled={busy} value="multiple">
              {t('multiple_dates')}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value={tab}>
          <WorkspaceColumns>
            <fieldset disabled={busy} className="@container grid min-w-0 gap-3">
              {review && rule ? (
                <ReviewDates
                  review={review}
                  rule={rule}
                  disabled={busy}
                  update={update}
                  overview={{ types: props.types }}
                />
              ) : (
                <DraftFields
                  selection={props.selection}
                  types={props.types}
                  rule={rule}
                  multiple={multiple}
                  onEdit={edit}
                  onRange={update}
                  onLoad={(request) => {
                    back();
                    props.onLoad(request);
                  }}
                />
              )}
            </fieldset>
            <SubmitDraft
              selection={props.selection}
              review={review}
              busy={busy}
              error={error}
              multiple={multiple}
              onBack={back}
              onReload={() => {
                back();
                props.onLoad({ ...start, source: options?.source, day: plan?.date, refresh: true });
              }}
            />
          </WorkspaceColumns>
        </TabsContent>
      </Tabs>
    </form>
  );
}

export function CreationWorkspace(
  props: Actions & { children: React.ReactNode; disconnected?: boolean },
) {
  const { selection, load, close, edit } = useDraftSelection(props);
  if (!selection || !props.draft) {
    return <Creation value={load}>{props.children}</Creation>;
  }
  return (
    <GuardedActivity disconnected={Boolean(props.disconnected)}>
      <DraftEditor {...props} selection={selection} onLoad={load} onEdit={edit} onClose={close} />
    </GuardedActivity>
  );
}
