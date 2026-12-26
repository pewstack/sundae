import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  PlannerActions,
  PlannerSettings,
  ServiceType,
  SettingsChange,
  Restriction,
} from '../../contracts';

type Configure = NonNullable<PlannerActions['configure']>;

function Categories(props: { settings: PlannerSettings; onSave: Configure; busy: boolean }) {
  const t = useTranslations('Planner');
  const [id, setId] = useState('');
  const { categories, version } = props.settings;
  const category = categories.find((entry) => entry.id === id);
  return (
    <details className="min-w-0 border-t border-border open:pb-3">
      <summary className="min-h-control cursor-pointer content-center text-heading-4">
        {t('categories')}
      </summary>
      <p className="my-2 text-body-sm text-subtle-foreground">{t('category_hint')}</p>
      <Field label={t('category')}>
        <NativeSelect
          value={id}
          onChange={(event) => {
            setId(event.target.value);
          }}
        >
          <NativeSelectOption value="">{t('new_category')}</NativeSelectOption>
          {categories.map((entry) => (
            <NativeSelectOption key={entry.id} value={entry.id}>
              {entry.name}
              {entry.archived && ` · ${t('archived')}`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <form
        key={id}
        className="mt-3 grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          const scope = values.get('scope');
          const name = values.get('category');
          const result = await props.onSave({
            type: 'category',
            version,
            category: {
              id: id || crypto.randomUUID(),
              name: typeof name === 'string' ? name : '',
              scope: scope === 'plan' || scope === 'item' ? scope : 'both',
              archived: values.has('archived'),
            },
          });
          if (result === 'ok') {
            setId('');
            form.reset();
          }
        }}
      >
        <Field label={t('category_name')}>
          <Input name="category" required maxLength={80} defaultValue={category?.name} />
        </Field>
        <Field label={t('category_scope')}>
          <NativeSelect name="scope" defaultValue={category?.scope ?? 'both'}>
            <NativeSelectOption value="both">{t('category_both')}</NativeSelectOption>
            <NativeSelectOption value="plan">{t('plan_notes')}</NativeSelectOption>
            <NativeSelectOption value="item">{t('category_item')}</NativeSelectOption>
          </NativeSelect>
        </Field>
        {category && (
          <Label>
            <Checkbox name="archived" defaultChecked={category.archived} />
            {t('archive_category')}
          </Label>
        )}
        <Button type="submit" className="justify-self-start" disabled={props.busy}>
          {t('save_category')}
        </Button>
      </form>
    </details>
  );
}

function LimitForm(props: {
  initial: Restriction;
  types: ServiceType[];
  busy: boolean;
  onSave: (rule: Restriction) => Promise<unknown>;
}) {
  const t = useTranslations('Planner');
  const [rule, setRule] = useState(props.initial);
  const ids = rule.serviceTypeIds;
  return (
    <form
      className="mt-3 grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        await props.onSave(rule);
      }}
    >
      <Label>
        <Checkbox
          checked={!ids}
          onCheckedChange={(checked) => {
            setRule({ ...rule, serviceTypeIds: checked === true ? null : [] });
          }}
        />
        {t('all_types')}
      </Label>
      {ids && (
        <fieldset className="grid gap-2 ps-4">
          <legend className="mb-2 text-label">{t('service_types')}</legend>
          {props.types.map(({ id, name }) => (
            <Label key={id}>
              <Checkbox
                checked={ids.includes(id)}
                onCheckedChange={(checked) => {
                  setRule({
                    ...rule,
                    serviceTypeIds:
                      checked === true ? [...ids, id] : ids.filter((entry) => entry !== id),
                  });
                }}
              />
              {name}
            </Label>
          ))}
        </fieldset>
      )}
      <Label>
        <Checkbox
          checked={rule.assignedOnly}
          onCheckedChange={(checked) => {
            setRule({ ...rule, assignedOnly: checked === true });
          }}
        />
        {t('assigned_only')}
      </Label>
      <p className="text-body-sm text-subtle-foreground">{t('assigned_hint')}</p>
      <Button
        type="submit"
        disabled={props.busy || ids?.length === 0}
        className="justify-self-start"
      >
        {t('save_access')}
      </Button>
    </form>
  );
}

function Settings(props: { settings: PlannerSettings; types: ServiceType[]; onSave: Configure }) {
  const t = useTranslations('Planner');
  const [userId, setUserId] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<Configure>>>();
  const [busy, setBusy] = useState(false);
  const { people, version } = props.settings;
  const person = people.find((row) => row.userId === userId);
  async function save(change: SettingsChange) {
    setBusy(true);
    let outcome: Awaited<ReturnType<Configure>>;
    try {
      outcome = await props.onSave(change);
    } catch {
      outcome = 'failed';
    }
    setResult(outcome);
    setBusy(false);
    return outcome;
  }
  return (
    <section className="mt-4 grid max-w-3xl gap-x-6 @2xl:grid-cols-2">
      <Categories settings={props.settings} onSave={save} busy={busy} />
      <details className="min-w-0 border-t border-border open:pb-3">
        <summary className="min-h-control cursor-pointer content-center text-heading-4">
          {t('plan_access')}
        </summary>
        <p className="my-2 text-body-sm text-subtle-foreground">{t('access_hint')}</p>
        <Field label={t('access_person')}>
          <NativeSelect
            value={userId}
            onChange={(event) => {
              setUserId(event.target.value);
              setResult(undefined);
            }}
          >
            <NativeSelectOption value="">{t('choose_person')}</NativeSelectOption>
            {people.map((entry) => (
              <NativeSelectOption key={entry.userId} value={entry.userId}>
                {entry.name || entry.userId}
                {entry.restriction && ` · ${t('restricted_access')}`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        {person && (
          <LimitForm
            key={`${userId}.${version}`}
            busy={busy}
            types={props.types}
            initial={person.restriction ?? { userId, assignedOnly: false, serviceTypeIds: null }}
            onSave={async (restriction) => await save({ type: 'access', version, restriction })}
          />
        )}
      </details>
      {result && (
        <output className="col-span-full">{t(result === 'ok' ? 'settings_saved' : result)}</output>
      )}
    </section>
  );
}

export function PlannerControls(props: {
  settings?: PlannerSettings;
  types: ServiceType[];
  onSave?: Configure;
}) {
  const handleSave = props.onSave;
  if (!props.settings || !handleSave) {
    return null;
  }
  return <Settings settings={props.settings} types={props.types} onSave={handleSave} />;
}
