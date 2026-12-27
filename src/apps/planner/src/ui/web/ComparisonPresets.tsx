import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { BookmarkIcon, Trash2Icon, UsersIcon } from 'lucide-react';
import { use, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  LineupTeam,
  Overview,
  PlannerResult,
  PresetAction,
  PresetChange,
  SelectablePlan,
  Workload,
} from '../../contracts';
import { planTarget } from '../../contracts';
import { MatrixContext } from './MatrixEditor';
import { rowKeys } from './OverviewControls';
import type { OverviewFilters, RowSettings } from './OverviewControls';

type Save = (change: PresetChange) => void;

function Presets(props: {
  kind: 'views' | 'lineups';
  onPreset: PresetAction;
  entries: { id: string; name: string }[];
  onChoose: (id: string) => void;
  children: (save: Save) => React.ReactNode;
}) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PlannerResult>();
  const [removing, setRemoving] = useState<string>();
  const views = props.kind === 'views';
  async function save(change: PresetChange) {
    setBusy(true);
    const next = await props.onPreset(change).catch(() => 'failed' as const);
    setResult(next);
    setBusy(false);
    setRemoving(undefined);
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value);
          setResult(undefined);
          setRemoving(undefined);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          aria-label={t(props.kind)}
          title={t(props.kind)}
          className="@max-xl/overview:size-11 @max-xl/overview:shrink-0 @max-xl/overview:p-0"
        >
          {views ? <BookmarkIcon aria-hidden="true" /> : <UsersIcon aria-hidden="true" />}
          <span className="@max-xl/overview:hidden">{t(props.kind)}</span>
        </Button>
      </DialogTrigger>
      <DialogContent data-private="" className="min-w-0 wrap-anywhere">
        <DialogHeader>
          <DialogTitle>{t(props.kind)}</DialogTitle>
          <DialogDescription>{t(views ? 'views_hint' : 'lineups_hint')}</DialogDescription>
        </DialogHeader>
        {result &&
          (result === 'ok' ? (
            <output>{t('preset_saved')}</output>
          ) : (
            <Alert variant="warning">{t(result)}</Alert>
          ))}
        <fieldset className="grid max-h-[55dvh] min-w-0 gap-3 overflow-auto px-1" disabled={busy}>
          {props.entries.map(({ id, name }) => (
            <div key={id} className="flex items-center justify-between gap-2">
              <Button
                className="min-w-0 flex-1 justify-start text-start"
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  props.onChoose(id);
                }}
              >
                {name}
              </Button>
              <Button
                variant="destructive-ghost"
                size={removing === id ? 'default' : 'icon'}
                aria-label={t('remove_preset', { name })}
                onClick={() => {
                  if (removing === id) {
                    void save({ type: 'remove', id });
                  } else {
                    setRemoving(id);
                  }
                }}
              >
                <Trash2Icon aria-hidden="true" />
                {removing === id && t('preset_confirm')}
              </Button>
            </div>
          ))}
          {props.children(save)}
        </fieldset>
        <DialogClose asChild>
          <Button disabled={busy} variant="ghost">
            {t('close')}
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

export function SavedViews(
  props: OverviewFilters & {
    rows: RowSettings;
    onPreset: PresetAction;
    onRows: (rows: RowSettings) => void;
  },
) {
  const t = useTranslations('Planner');
  const [name, setName] = useState('');
  const { views = [], period, compare } = props.overview;
  return (
    <Presets
      kind="views"
      onPreset={props.onPreset}
      entries={views}
      onChoose={(id) => {
        const view = views.find((item) => item.id === id);
        if (view) {
          const rows = { ...props.rows };
          for (const row of rowKeys) {
            rows[row] = view.rows.includes(row);
          }
          props.onRows(rows);
          props.onPeriod(view.period, view.compare, view.filters, id);
        }
      }}
    >
      {(save) => (
        <form
          className="grid min-w-0 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save({
              type: 'view',
              name,
              period,
              compare,
              filters: { series: props.view?.series, season: props.view?.season },
              rows: rowKeys.filter((key) => props.rows[key]),
            });
          }}
        >
          <Field label={t('view_name')}>
            <Input
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
              required
              maxLength={80}
            />
          </Field>
          <Button type="submit" disabled={!name.trim()}>
            {t('save_view')}
          </Button>
        </form>
      )}
    </Presets>
  );
}

function LineupForm(props: { teams: LineupTeam[]; people: Workload[]; onSave: Save }) {
  const t = useTranslations('Planner');
  const [teamId, setTeamId] = useState(props.teams[0]?.teamId);
  const [name, setName] = useState('');
  const [picks, setPicks] = useState<Record<string, string>>({});
  const team = props.teams.find((row) => row.teamId === teamId);
  if (!team) {
    return null;
  }
  const slots = team.roles.flatMap((role) =>
    Array.from({ length: role.needed }, (_, index) => {
      const key = `${role.id}/${index + 1}`;
      return { role, key, seat: index + 1, userId: picks[key] ?? '' };
    }),
  );
  const taken = new Set(Object.values(picks));
  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        props.onSave({
          type: 'lineup',
          teamId: team.teamId,
          serviceTypeId: team.serviceTypeId,
          name,
          seats: slots.map(({ role, seat, userId }) => ({ positionId: role.id, seat, userId })),
        });
      }}
    >
      <Field label={t('lineup_name')}>
        <Input
          required
          maxLength={80}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </Field>
      <Field label={t('position_group')}>
        <NativeSelect
          value={teamId}
          onChange={(event) => {
            setTeamId(event.target.value);
            setPicks({});
          }}
        >
          {props.teams.map((row) => (
            <NativeSelectOption key={row.teamId} value={row.teamId}>
              {row.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {slots.map(({ key, role, seat, userId }) => (
        <Field
          key={key}
          error={role.eligible.length ? undefined : t('auto_unqualified')}
          label={`${role.name} · ${seat}`}
        >
          <NativeSelect
            required
            value={userId}
            onChange={(event) => {
              setPicks({ ...picks, [key]: event.target.value });
            }}
          >
            <NativeSelectOption value="">{t('choose_person')}</NativeSelectOption>
            {props.people
              .filter((row) => role.eligible.includes(row.userId))
              .map((person) => (
                <NativeSelectOption
                  key={person.userId}
                  value={person.userId}
                  disabled={person.userId !== userId && taken.has(person.userId)}
                >
                  {person.name || t('unnamed')}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </Field>
      ))}
      <Button type="submit" disabled={!name.trim() || slots.some((slot) => !slot.userId)}>
        {t('save_lineup')}
      </Button>
    </form>
  );
}

export function TeamLineups(props: {
  team: NonNullable<Overview['team']>;
  selected: SelectablePlan[];
  onPreset: PresetAction;
}) {
  const editor = use(MatrixContext);
  const { team, selected } = props;
  const type = selected[0]?.serviceTypeId;
  const teams = team.lineupTeams?.filter(
    (row) =>
      row.serviceTypeId === type &&
      selected.some((plan) =>
        plan.selection.roleIndexes?.some((index) => team.roles[index]?.teamId === row.teamId),
      ),
  );
  if (!editor || !teams?.length || selected.some((plan) => plan.serviceTypeId !== type)) {
    return null;
  }
  const entries = (team.lineups ?? []).flatMap((lineup) => {
    const match = teams.find(
      (row) => row.teamId === lineup.teamId && row.serviceTypeId === lineup.serviceTypeId,
    );
    return match ? [{ id: lineup.id, name: [lineup.name, match.name].join(' · ') }] : [];
  });
  return (
    <Presets
      kind="lineups"
      entries={entries}
      onPreset={props.onPreset}
      onChoose={(id) => {
        const entry = entries.find((row) => row.id === id);
        if (entry) {
          editor.review({
            title: entry.name,
            input: { type: 'lineup', lineupId: id, plans: selected.map(planTarget) },
          });
        }
      }}
    >
      {(save) => <LineupForm teams={teams} people={team.people} onSave={save} />}
    </Presets>
  );
}
