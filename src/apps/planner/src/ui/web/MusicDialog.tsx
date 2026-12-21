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
import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  MusicActions,
  Plan,
  PlannerActions,
  PlannerResult,
  SongPlanActions,
} from '../../contracts';
import { maxItems } from '../../Order';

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
  empty: string;
  success?: string;
  load: () => Promise<Choice[] | undefined>;
}) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Choice[]>();
  const [selected, setSelected] = useState('');
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const request = useRef(0);
  const choice = choices?.find((row) => row.id === selected) ?? choices?.[0];

  async function show(next: boolean) {
    if (pending) {
      return;
    }
    setOpen(next);
    request.current += 1;
    if (!next) {
      return;
    }
    const { current } = request;
    setError(undefined);
    setSaved(false);
    setSelected('');
    setChoices(undefined);
    try {
      const result = await props.load();
      if (current === request.current) {
        setChoices(result);
        if (!result) {
          setError('unavailable');
        }
      }
    } catch {
      if (current === request.current) {
        setError('unavailable');
      }
    }
  }

  async function save() {
    if (!choice || pending) {
      return;
    }
    setPending(true);
    try {
      const result = await choice.save();
      if (result === 'ok') {
        setSaved(true);
        setOpen(false);
      } else {
        setError(result);
      }
    } catch {
      setError('failed');
    }
    setPending(false);
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-fit max-w-full print:hidden">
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
        {choice ? (
          <Field label={props.label} error={choice.full ? t('collection_limit') : undefined}>
            <NativeSelect
              disabled={pending}
              value={choice.id}
              onChange={(event) => {
                setSelected(event.target.value);
                setError(undefined);
              }}
            >
              {choices?.map((row) => (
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
  plan: Plan;
  music: MusicActions;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const { plan } = props;
  return (
    <MusicDialog
      title={t('import_collection')}
      hint={t('import_hint')}
      label={t('collection')}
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
