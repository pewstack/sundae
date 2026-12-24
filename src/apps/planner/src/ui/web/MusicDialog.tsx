import type { Song } from '@sundae/app-songs/contracts';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { ListPlusIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  MusicActions,
  Plan,
  PlannerActions,
  PlannerResult,
  SongPlanActions,
} from '../../contracts';
import { maxItems } from '../../Order';
import type { LeaveEditor } from './PlannerGuard';

type Choice = {
  id: string;
  label: string;
  full?: boolean;
  save: () => Promise<PlannerResult>;
};

function MusicDialog(props: {
  title: string;
  hint: string;
  label: string;
  placeholder: string;
  empty: string;
  success?: string;
  leave?: LeaveEditor;
  disabled?: boolean;
  load: () => Promise<Choice[] | undefined>;
}) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Choice[]>();
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const request = useRef(0);
  const choice = choices?.find((row) => row.id === selected);

  function clearChoices() {
    request.current += 1;
    setChoices(undefined);
  }

  function show(next: boolean) {
    if (pending) {
      return;
    }
    setOpen(next);
    clearChoices();
    setSelected(undefined);
    setError(undefined);
    setSaved(false);
  }

  const load = useEffectEvent(async () => await props.load());
  useEffect(() => {
    async function refresh() {
      request.current += 1;
      const { current } = request;
      const result = await load().catch(() => null);
      if (current !== request.current) {
        return;
      }
      setChoices(result ?? undefined);
      if (result) {
        setSelected((id) => {
          // Only preselect on opening. A removed choice requires a new selection.
          if (id === undefined) {
            return result[0]?.id ?? '';
          }
          return result.some((row) => row.id === id) ? id : '';
        });
        setError((previous) => (previous === 'unavailable' ? undefined : previous));
      } else {
        setSelected('');
        setError('unavailable');
      }
    }
    let timer: number | undefined;
    if (open) {
      void refresh();
      timer = window.setInterval(refresh, 30_000);
      window.addEventListener('focus', refresh);
    }
    return () => {
      request.current += 1;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [open]);

  async function save() {
    if (!choice || pending) {
      return;
    }
    setPending(true);
    const result = await choice.save().catch(() => 'failed' as const);
    if (result === 'ok') {
      setSaved(true);
      setOpen(false);
    } else {
      if (result === 'collection_unavailable' || result === 'unavailable' || result === 'failed') {
        clearChoices();
        setSelected('');
      }
      setError(result);
    }
    setPending(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next && props.leave) {
          props.leave(() => {
            show(true);
          });
        } else {
          show(next);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          disabled={props.disabled}
          variant="outline"
          className="w-fit max-w-full print:hidden"
        >
          <ListPlusIcon aria-hidden="true" />
          {props.title}
        </Button>
      </DialogTrigger>
      {saved && props.success && (
        <output className="text-body-sm text-primary print:hidden">{props.success}</output>
      )}
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.hint}</DialogDescription>
        </DialogHeader>
        {choices?.length ? (
          <Field label={props.label} error={choice?.full ? t('collection_limit') : undefined}>
            <NativeSelect
              disabled={pending}
              value={choice?.id ?? ''}
              onChange={(event) => {
                setSelected(event.target.value);
                setError(undefined);
              }}
            >
              {!choice && <NativeSelectOption value="">{props.placeholder}</NativeSelectOption>}
              {choices.map((row) => (
                <NativeSelectOption key={row.id} value={row.id}>
                  {row.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        ) : (
          !error && <output>{choices ? props.empty : t('loading')}</output>
        )}
        {error && <Alert variant="destructive">{t(error)}</Alert>}
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={pending} variant="outline">
              {t('close')}
            </Button>
          </DialogClose>
          <Button disabled={!choice || choice.full} loading={pending} onClick={save}>
            {props.title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ImportCollection(props: {
  leave: LeaveEditor;
  disabled: boolean;
  plan: Plan;
  music: MusicActions;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const { plan } = props;
  return (
    <MusicDialog
      leave={props.leave}
      disabled={props.disabled}
      title={t('import_collection')}
      hint={t('import_hint')}
      label={t('collection')}
      placeholder={t('select_collection')}
      empty={t('empty_collections')}
      load={async () => {
        const choices = await props.music.collections();
        return choices?.map((row) => ({
          id: row.id,
          label: [
            row.title,
            t(row.isPublic ? 'collection_public' : 'collection_private'),
            t('item_count', { count: row.count }),
          ].join(' · '),
          full: row.count + plan.order.items.length > maxItems,
          save: async () =>
            await props.onSave({
              type: 'importCollection',
              id: plan.id,
              version: plan.version,
              collectionId: row.id,
              collectionVersion: row.version,
            }),
        }));
      }}
    />
  );
}

export function AddToPlan(props: {
  actions: SongPlanActions;
  song: Song;
  performanceKey: Song['key'];
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { song } = props;
  return (
    <MusicDialog
      title={t('add_to_plan')}
      hint={t('add_to_plan_hint', {
        title: song.title,
        arrangement: song.arrangement,
        revision: song.revision,
        key: props.performanceKey,
      })}
      label={t('upcoming')}
      placeholder={t('select_plan')}
      empty={t('empty_upcoming')}
      success={t('added_to_plan')}
      load={async () => {
        const plans = await props.actions.plans();
        return plans?.map((row) => ({
          id: row.id,
          label: [
            format.dateTime(new Date(row.date), { dateStyle: 'medium', timeZone: 'UTC' }),
            row.time,
            row.service,
            row.title,
          ]
            .filter(Boolean)
            .join(' · '),
          save: async () =>
            await props.actions.append({
              type: 'appendSong',
              id: row.id,
              version: row.version,
              key: props.performanceKey,
              revisionId: song.revisionId,
            }),
        }));
      }}
    />
  );
}
