'use client';

import { timezoneOptions } from '@sundae/app-churches/validations';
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
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { CalendarPlusIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useTranslations } from 'use-intl';
import type { SaveServiceType, ServiceType, ServiceTypesSnapshot } from '../../contracts';

function TypeFields(props: { value: ServiceType }) {
  const t = useTranslations('Planner');
  return (
    <div className="grid gap-4">
      <Field label={t('type_name')}>
        <Input
          name="name"
          required
          pattern=".*\S.*"
          maxLength={100}
          defaultValue={props.value.name}
        />
      </Field>
      <Field label={t('venue')}>
        <Input name="venue" maxLength={200} defaultValue={props.value.venue} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <Field label={t('time_column')}>
          <Input name="time" type="time" required defaultValue={props.value.time} />
        </Field>
        <Field label={t('timezone')}>
          <NativeSelect name="timezone" defaultValue={props.value.timezone}>
            {timezoneOptions(props.value.timezone).map((zone) => (
              <NativeSelectOption key={zone} value={zone}>
                {zone.replaceAll('_', ' ')}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
    </div>
  );
}

function TypeEditor(props: { type?: ServiceType; timezone: string; onSave: SaveServiceType }) {
  const t = useTranslations('Planner');
  const [draft, setDraft] = useState<ServiceType>();
  const [error, setError] = useState<Exclude<Awaited<ReturnType<SaveServiceType>>, 'ok'>>();
  const [pending, startTransition] = useTransition();

  function openChange(open: boolean) {
    if (pending) {
      return;
    }
    setError(undefined);
    setDraft(
      open
        ? (props.type ?? {
            id: crypto.randomUUID(),
            name: '',
            venue: '',
            timezone: props.timezone,
            time: '10:00',
            version: 0,
          })
        : undefined,
    );
  }

  function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || pending) {
      return;
    }
    const fields = new FormData(event.currentTarget);
    function field(name: string) {
      const value = fields.get(name);
      return typeof value === 'string' ? value : '';
    }
    setError(undefined);
    startTransition(async () => {
      const result = await props
        .onSave({
          ...draft,
          name: field('name'),
          venue: field('venue'),
          time: field('time'),
          timezone: field('timezone'),
        })
        .catch(() => 'unavailable' as const);
      if (result === 'ok') {
        setDraft(undefined);
      } else {
        setError(result);
      }
    });
  }

  return (
    <Dialog open={Boolean(draft)} onOpenChange={openChange}>
      <DialogTrigger asChild>
        {props.type ? (
          <Button variant="outline" aria-label={t('edit_named_type', { name: props.type.name })}>
            <PencilIcon aria-hidden="true" />
            {t('edit')}
          </Button>
        ) : (
          <Button>
            <PlusIcon aria-hidden="true" />
            {t('new_type')}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(props.type ? 'edit_type' : 'new_type')}</DialogTitle>
          <DialogDescription>{t('type_hint')}</DialogDescription>
        </DialogHeader>
        {draft && (
          <form onSubmit={save} className="grid gap-5">
            <fieldset disabled={pending}>
              <TypeFields value={draft} />
            </fieldset>
            {error && <Alert variant="destructive">{t(error)}</Alert>}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={pending}>
                  {t('cancel_edit')}
                </Button>
              </DialogClose>
              <Button type="submit" loading={pending}>
                {t('save_type')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ServiceTypes(props: {
  churchName: string;
  snapshot: ServiceTypesSnapshot;
  onSave: SaveServiceType;
}) {
  const t = useTranslations('Planner');
  const { types, canEdit, timezone } = props.snapshot;
  return (
    <section className="@container pb-8">
      <WorkspacePageHeader
        heading={t('service_types')}
        metadata={props.churchName}
        actions={canEdit && <TypeEditor timezone={timezone} onSave={props.onSave} />}
      />
      {types.length === 0 ? (
        <Empty className="mx-auto max-w-sm py-12">
          <CalendarPlusIcon aria-hidden="true" />
          <h2 className="text-heading-3 text-heading">{t('no_types')}</h2>
          {canEdit && <p>{t('first_type')}</p>}
        </Empty>
      ) : (
        <ul className="@container max-w-3xl divide-y divide-border">
          {types.map((type) => (
            <li key={type.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 basis-full wrap-anywhere @2xl:flex-1">
                <h2 className="text-heading-4">{type.name}</h2>
                <p className="text-body-sm text-subtle-foreground">
                  <time data-numeric>{type.time}</time> · {type.timezone.replaceAll('_', ' ')}
                  {type.venue && ` · ${type.venue}`}
                </p>
              </div>
              {canEdit && <TypeEditor type={type} timezone={type.timezone} onSave={props.onSave} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
