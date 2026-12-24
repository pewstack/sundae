import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { CopyIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { CopyChoice, OverviewActions, OverviewSummary, PlannerResult } from '../../contracts';

function PlanPicker(props: {
  label: string;
  plans: OverviewSummary[];
  selected?: OverviewSummary;
  select: (plan?: OverviewSummary) => void;
}) {
  const t = useTranslations('Planner');
  return (
    <Field label={props.label}>
      <NativeSelect
        value={props.selected?.id ?? ''}
        onChange={(event) => {
          props.select(props.plans.find((row) => row.id === event.target.value));
        }}
      >
        <NativeSelectOption value="">{t('select_plan')}</NativeSelectOption>
        {props.plans.map((plan) => (
          <NativeSelectOption key={plan.id} value={plan.id}>
            {[
              plan.date,
              plan.service,
              plan.services.map((slot) => slot.time).join(' / '),
              plan.title,
            ]
              .filter(Boolean)
              .join(' · ')}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function CopySelection(props: {
  plans: OverviewSummary[];
  enabled: boolean;
  actions: Pick<OverviewActions, 'sources' | 'choices' | 'copy'>;
}) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<OverviewSummary>();
  const [to, setTo] = useState<OverviewSummary>();
  const [items, setItems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<PlannerResult>();
  const [sources, setSources] = useState<OverviewSummary[]>();
  const [choices, setChoices] = useState<CopyChoice[]>();
  const request = useRef(0);

  function resetSelection(plan?: OverviewSummary) {
    request.current += 1;
    setFrom(plan);
    setItems([]);
    setTo(undefined);
    setStatus(undefined);
    setChoices(undefined);
  }

  async function changeOpen(value: boolean) {
    if (busy) {
      return;
    }
    setOpen(value);
    resetSelection();
    setSources(undefined);
    if (!value) {
      return;
    }
    const generation = request.current;
    const ids = await props.actions.sources().catch(() => null);
    if (generation !== request.current) {
      return;
    }
    if (!ids) {
      setStatus('unavailable');
      return;
    }
    const eligible = new Set(ids);
    setSources(props.plans.filter((plan) => eligible.has(plan.id)));
  }

  async function selectSource(plan?: OverviewSummary) {
    resetSelection(plan);
    const generation = request.current;
    if (!plan?.draft) {
      return;
    }
    const result = await props.actions
      .choices({ id: plan.id, version: plan.draft.version })
      .catch(() => null);
    if (generation === request.current) {
      if (result) {
        setChoices(result);
      } else {
        setStatus('unavailable');
      }
    }
  }

  async function submit() {
    if (!from?.draft || !to?.draft || busy) {
      return;
    }
    setBusy(true);
    const result = await props.actions
      .copy({
        source: { id: from.id, version: from.draft.version },
        destination: { id: to.id, version: to.draft.version },
        items,
      })
      .catch(() => 'failed' as const);
    setBusy(false);
    setStatus(result);
    if (result === 'ok') {
      setOpen(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          void changeOpen(value);
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="outline"
            className="@max-xl:size-11 @max-xl:shrink-0 @max-xl:p-0"
            aria-label={t('copy_items')}
            title={t('copy_items')}
            disabled={!props.enabled}
          >
            <CopyIcon aria-hidden="true" />
            <span className="@max-xl:hidden">{t('copy_items')}</span>
          </Button>
        </DialogTrigger>
        <DialogContent data-private="">
          <DialogHeader>
            <DialogTitle>{t('copy_items')}</DialogTitle>
            <DialogDescription>{t('selection_hint')}</DialogDescription>
          </DialogHeader>
          <fieldset disabled={busy} className="grid min-w-0 gap-3">
            {sources &&
              (sources.length ? (
                <PlanPicker
                  label={t('source_plan')}
                  plans={sources}
                  selected={from}
                  select={(plan) => {
                    void selectSource(plan);
                  }}
                />
              ) : (
                <output>{t('empty_order')}</output>
              ))}
            {from && (
              <PlanPicker
                label={t('destination_plan')}
                plans={props.plans.filter((plan) => plan.id !== from.id && !plan.cancelled)}
                selected={to}
                select={setTo}
              />
            )}
            {(!sources || (from && !choices)) && !status && <output>{t('loading_items')}</output>}
            {choices?.map((item) => (
              <Label key={item.id} className="cursor-pointer">
                <Checkbox
                  checked={items.includes(item.id)}
                  onCheckedChange={(checked) => {
                    setItems(checked ? [...items, item.id] : items.filter((id) => id !== item.id));
                  }}
                />
                <span>
                  {[
                    t(item.section),
                    t(item.kind),
                    item.title,
                    item.key,
                    item.placement && t(item.placement),
                    item.times && t('only_at', { times: item.times.join(' · ') }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </Label>
            ))}
          </fieldset>
          {status && status !== 'ok' && <Alert variant="destructive">{t(status)}</Alert>}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                void changeOpen(false);
              }}
            >
              {t('close')}
            </Button>
            <Button loading={busy} disabled={!to || !items.length} onClick={submit}>
              {t('append_selection', { count: items.length })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {status === 'ok' && (
        <output className="self-center text-primary">{t('selection_saved')}</output>
      )}
    </>
  );
}
