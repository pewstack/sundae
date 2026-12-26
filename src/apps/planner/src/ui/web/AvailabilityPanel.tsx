import { timezones } from '@sundae/app-churches/validations';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { XIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Availability, Block, HouseholdMode, ScheduleAction } from '../../contracts';
import { useScheduleChange } from './TeamControls';

type Props = { data: Availability; onChange: ScheduleAction };
const repeats = ['daily', 'weekly', 'fortnightly'] as const;

export function BlockEditor(props: Props & { block?: Block; date?: string }) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const { busy, submit, error } = useScheduleChange(props.onChange);
  const { block, date, data } = props;
  const editing = Boolean(block ?? date);
  const [version, setVersion] = useState(data.version);
  const [partial, setPartial] = useState(Boolean(block?.hours));
  const [repeat, setRepeat] = useState(block?.repeat ?? 'daily');
  const [from, setFrom] = useState(block?.from ?? date ?? '');
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setVersion(data.version);
        setPartial(Boolean(block?.hours));
        setRepeat(block?.repeat ?? 'daily');
        setFrom(block?.from ?? date ?? '');
      }}
    >
      <DialogTrigger asChild>
        <Button variant={editing ? 'ghost' : 'outline'}>{t(editing ? 'edit' : 'add_block')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('unavailable_dates')}</DialogTitle>
          <DialogDescription>{t('block_hint')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const value = (key: string) => {
              const field = fields.get(key);
              return typeof field === 'string' ? field : '';
            };
            const next = {
              id: block?.id ?? crypto.randomUUID(),
              from,
              through: value('through') || (repeat === 'daily' ? from : null),
              repeat,
              timezone: value('timezone'),
              hours: partial ? { start: value('start'), end: value('end') } : null,
            };
            if (
              await submit({
                type: 'settings',
                version,
                edit: { kind: 'block', block: next, replaceDate: date },
              })
            ) {
              setOpen(false);
            }
          }}
        >
          <fieldset className="grid min-w-0 gap-3" disabled={busy}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('from')}>
                <Input
                  type="date"
                  required
                  value={from}
                  onChange={(event) => {
                    setFrom(event.target.value);
                  }}
                />
              </Field>
              <Field label={t('through')}>
                <Input name="through" type="date" min={from} defaultValue={block?.through ?? ''} />
              </Field>
            </div>
            <Field label={t('block_repeat')}>
              <NativeSelect
                value={repeat}
                onChange={(event) => {
                  setRepeat(repeats.find((item) => item === event.target.value) ?? 'daily');
                }}
              >
                {repeats.map((item) => (
                  <NativeSelectOption value={item} key={item}>
                    {t(item)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t('block_zone')}>
              <NativeSelect name="timezone" defaultValue={block?.timezone ?? data.timezone}>
                {timezones.map((zone) => (
                  <NativeSelectOption value={zone} key={zone}>
                    {zone.replaceAll('_', ' ')}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Label>
              <Checkbox
                checked={partial}
                onCheckedChange={(value) => {
                  setPartial(value === true);
                }}
              />
              {t('partial_day')}
            </Label>
            {partial && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('block_start')}>
                    <Input type="time" required name="start" defaultValue={block?.hours?.start} />
                  </Field>
                  <Field label={t('block_end')}>
                    <Input type="time" required name="end" defaultValue={block?.hours?.end} />
                  </Field>
                </div>
                <p className="text-body-sm">{t('overnight_hint')}</p>
              </>
            )}
            {error && <Alert variant="destructive">{t(error)}</Alert>}
            <Button type="submit" loading={busy}>
              {t('save_changes')}
            </Button>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Blocks(props: Props) {
  const t = useTranslations('Planner');
  const { busy, error, submit } = useScheduleChange(props.onChange);
  return (
    <>
      <BlockEditor {...props} />
      <ul className="divide-y divide-border" aria-live="polite">
        {props.data.blocks.map((block) => {
          const { id, from, through, hours, timezone, repeat } = block;
          const label = [
            from,
            through !== from && (through ?? t('no_end')),
            t(repeat),
            hours && `${hours.start}–${hours.end}`,
            timezone,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <li className="flex flex-wrap items-center gap-1 py-2 text-body-sm" key={id}>
              <span className="w-full">{label}</span>
              <BlockEditor {...props} block={block} />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('remove_date', { date: label })}
                disabled={busy}
                onClick={() => {
                  void submit({
                    type: 'settings',
                    version: props.data.version,
                    edit: { kind: 'delete', id },
                  });
                }}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      {error && <Alert variant="destructive">{t(error)}</Alert>}
    </>
  );
}

function Preferences(props: Props) {
  const t = useTranslations('Planner');
  const { preferences, teams, version } = props.data;
  const { busy, error, submit } = useScheduleChange(props.onChange);
  const [times, setTimes] = useState(preferences.times);
  const [time, setTime] = useState('');
  const [weeks, setWeeks] = useState(preferences.weeks);
  const [saved, setSaved] = useState(false);
  return (
    <form
      onChange={() => {
        setSaved(false);
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const limits = teams.flatMap((team) =>
          form.get(team.id) ? [{ teamId: team.id, monthly: Number(form.get(team.id)) }] : [],
        );
        const monthly = form.get('monthly') ? Number(form.get('monthly')) : null;
        const updated = await submit({
          type: 'settings',
          version,
          edit: { kind: 'preferences', preferences: { monthly, weeks, times, limits } },
        });
        setSaved(updated);
      }}
    >
      <fieldset className="grid min-w-0 gap-3 pt-3" disabled={busy}>
        <p>{t('limits_hint')}</p>
        <Field label={t('monthly_cap')}>
          <Input
            name="monthly"
            type="number"
            min={0}
            max={31}
            defaultValue={preferences.monthly ?? ''}
          />
        </Field>
        {teams.map((team) => (
          <Field key={team.id} label={t('team_cap', { name: team.name })}>
            <Input
              type="number"
              min={0}
              max={31}
              name={team.id}
              defaultValue={preferences.limits.find((row) => team.id === row.teamId)?.monthly ?? ''}
            />
          </Field>
        ))}
        <fieldset className="flex flex-wrap gap-3">
          <legend className="mb-2 text-label">{t('preferred_weeks')}</legend>
          {[1, 2, 3, 4, 5].map((week) => (
            <Label key={week}>
              <Checkbox
                checked={weeks.includes(week)}
                onCheckedChange={(value) => {
                  setSaved(false);
                  setWeeks(
                    value === true ? [...weeks, week] : weeks.filter((item) => item !== week),
                  );
                }}
              />
              {week}
            </Label>
          ))}
        </fieldset>
        <p>{t('weeks_hint')}</p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label={t('preferred_times')}>
            <Input
              type="time"
              value={time}
              onChange={(event) => {
                setTime(event.target.value);
              }}
            />
          </Field>
          <Button
            type="button"
            variant="outline"
            disabled={!time || times.includes(time)}
            onClick={() => {
              setSaved(false);
              setTimes([...times, time].toSorted());
              setTime('');
            }}
          >
            {t('add_service')}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1">
          {times.map((item) => (
            <Button
              key={item}
              type="button"
              variant="outline"
              aria-label={t('remove_date', { date: item })}
              onClick={() => {
                setSaved(false);
                setTimes(times.filter((row) => row !== item));
              }}
            >
              {item}
              <XIcon aria-hidden="true" />
            </Button>
          ))}
        </div>
        <Button type="submit" loading={busy} disabled={Boolean(time)}>
          {t('save_changes')}
        </Button>
        {error && <Alert variant="destructive">{t(error)}</Alert>}
        {saved && <output>{t('comm_saved')}</output>}
      </fieldset>
    </form>
  );
}

function Household(props: Props) {
  const t = useTranslations('Planner');
  const { busy, error, submit } = useScheduleChange(props.onChange);
  const [mode, setMode] = useState<HouseholdMode>('together');
  const [code, setCode] = useState('');
  const { links } = props.data;
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-3 pt-3">
      <p>{t('household_hint')}</p>
      {links.map((row) => (
        <div key={row.id} className="grid min-w-0 gap-2 border-b border-border pb-3">
          <strong>
            {[row.name ?? (row.state === 'invite' ? null : t('unnamed')), t(row.mode)]
              .filter(Boolean)
              .join(' · ')}
          </strong>
          {row.state === 'invite' ? (
            <Field label={t('link_code')}>
              <Input
                readOnly
                value={row.id}
                onFocus={(event) => {
                  event.target.select();
                }}
              />
            </Field>
          ) : (
            <span>{t(`household_${row.state}`)}</span>
          )}
          {row.confirmation && (
            <Button
              onClick={() => {
                if (row.confirmation) {
                  void submit({
                    type: 'household',
                    edit: { kind: 'confirm', id: row.id, confirmation: row.confirmation },
                  });
                }
              }}
            >
              {t('confirm_link')}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => {
              void submit({ type: 'household', edit: { kind: 'remove', id: row.id } });
            }}
          >
            {t('revoke')}
          </Button>
        </div>
      ))}
      <Field label={t('household_choice')}>
        <NativeSelect
          value={mode}
          onChange={(event) => {
            setMode(event.target.value === 'together' ? 'together' : 'separate');
          }}
        >
          <NativeSelectOption value="together">{t('together')}</NativeSelectOption>
          <NativeSelectOption value="separate">{t('separate')}</NativeSelectOption>
        </NativeSelect>
      </Field>
      {!links.some((row) => row.state === 'invite') && (
        <Button
          variant="outline"
          onClick={() => {
            void submit({ type: 'household', edit: { kind: 'invite', mode } });
          }}
        >
          {t('create_code')}
        </Button>
      )}
      <Field label={t('enter_code')}>
        <Input
          value={code}
          autoComplete="off"
          onChange={(event) => {
            setCode(event.target.value);
          }}
        />
      </Field>
      <Button
        disabled={!code.trim()}
        onClick={async () => {
          if (await submit({ type: 'household', edit: { kind: 'join', id: code.trim(), mode } })) {
            setCode('');
          }
        }}
      >
        {t('join_household')}
      </Button>
      {error && (
        <Alert variant="destructive">{t(error === 'conflict' ? 'household_error' : error)}</Alert>
      )}
    </fieldset>
  );
}

export function ServingSettings(props: Props) {
  const t = useTranslations('Planner');
  const { sharing, version } = props.data;
  const { busy, error, submit } = useScheduleChange(props.onChange);
  return (
    <section className="grid min-w-0 gap-1 border-t border-border pt-4 text-body-sm">
      <details>
        <summary className="min-h-control cursor-pointer content-center text-label text-primary">
          {t('serving_preferences')}
        </summary>
        <Preferences key={JSON.stringify([props.data.preferences, props.data.teams])} {...props} />
      </details>
      <details>
        <summary className="min-h-control cursor-pointer content-center text-label text-primary">
          {t('household')}
        </summary>
        <Household {...props} />
      </details>
      <details>
        <summary className="min-h-control cursor-pointer content-center text-label text-primary">
          {t('sharing')}
        </summary>
        <div className="grid gap-3 pt-3">
          <p>{t('sharing_hint')}</p>
          <Button
            variant="outline"
            loading={busy}
            onClick={() => {
              void submit({
                type: 'settings',
                version,
                edit: { kind: 'sharing', enabled: !sharing },
              });
            }}
          >
            {t(sharing ? 'stop_sharing' : 'start_sharing')}
          </Button>
          {error && <Alert variant="destructive">{t(error)}</Alert>}
        </div>
      </details>
    </section>
  );
}
