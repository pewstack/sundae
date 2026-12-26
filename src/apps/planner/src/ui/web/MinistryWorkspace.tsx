import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { PencilIcon, PlusIcon, UserPlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  MinistryAction,
  MinistryChange,
  MinistryDirectory,
  PlannerResult,
} from '../../contracts';
import { useDialogGuard } from './PlannerGuard';
import { Initials } from './TeamControls';

type Team = MinistryDirectory['teams'][number];
type Edit = (change: MinistryChange) => void;

function Checklist(props: {
  title: string;
  choices: { id: string; name: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <fieldset className="grid gap-1">
      <legend className="text-label">{props.title}</legend>
      {props.choices.map(({ id, name }) => (
        <Label className="cursor-pointer py-1" key={id}>
          <Checkbox
            checked={props.selected.includes(id)}
            onCheckedChange={(checked) => {
              props.onChange(
                checked ? [...props.selected, id] : props.selected.filter((key) => key !== id),
              );
            }}
          />
          {name}
        </Label>
      ))}
    </fieldset>
  );
}

function MemberFields(props: {
  change: Extract<MinistryChange, { type: 'member' }>;
  directory: MinistryDirectory;
  team: Team;
  update: Edit;
  adding: boolean;
}) {
  const { change, directory, team, update } = props;
  const t = useTranslations('Planner');
  const members = new Set(team.members.map((row) => row.userId));
  return (
    <>
      <Field label={t('team_member')}>
        <NativeSelect
          required
          value={change.userId}
          disabled={!props.adding}
          onChange={(event) => {
            const person = directory.people.find((row) => row.userId === event.target.value);
            update({
              ...change,
              userId: person?.userId ?? '',
              generation: person?.generation ?? '',
            });
          }}
        >
          {props.adding && <NativeSelectOption value="">{t('choose_member')}</NativeSelectOption>}
          {directory.people
            .filter((row) =>
              props.adding ? !members.has(row.userId) : row.userId === change.userId,
            )
            .map((row) => (
              <NativeSelectOption key={row.userId} value={row.userId}>
                {row.name || t('unnamed')}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      </Field>
      <Label>
        <Checkbox
          checked={change.active}
          onCheckedChange={(value) => {
            update({ ...change, active: value === true });
          }}
        />
        {t('team_active')}
      </Label>
      <Label>
        <Checkbox
          checked={change.leader}
          onCheckedChange={(value) => {
            update({ ...change, leader: value === true });
          }}
        />
        {t('team_leader')}
      </Label>
      {team.positions.length > 0 && (
        <Checklist
          title={t('qualified_for')}
          choices={team.positions}
          selected={change.positionIds}
          onChange={(positionIds) => {
            update({ ...change, positionIds });
          }}
        />
      )}
    </>
  );
}

const dialogTitles = { team: 'ministry', role: 'position', member: 'team_member' } as const;

function MinistryDialog(props: {
  initial: MinistryChange;
  directory: MinistryDirectory;
  onSave: MinistryAction;
  onClose: () => void;
}) {
  const t = useTranslations('Planner');
  const [change, setChange] = useState(props.initial);
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const guard = useDialogGuard(props.onClose);
  const team = props.directory.teams.find((row) => row.id === change.id);
  const stale = (team?.version ?? 0) !== change.version;
  const update: Edit = (next) => {
    guard.markDirty();
    setChange(next);
    setError(undefined);
  };
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guard.pending || stale) {
      return;
    }
    const result = await guard.submit(props.onSave(change).catch(() => 'failed' as const));
    if (result === 'ok') {
      props.onClose();
    } else {
      setError(result);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !guard.pending) {
          guard.dismiss();
        }
      }}
    >
      {guard.confirmation}
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{t(dialogTitles[change.type])}</DialogTitle>
          <DialogDescription>
            {t(change.type === 'member' ? 'member_hint' : 'ministry_defaults')}
          </DialogDescription>
        </DialogHeader>
        <form className="grid min-w-0 gap-4" onSubmit={submit}>
          <fieldset disabled={guard.pending || stale} className="grid min-w-0 gap-3">
            {change.type !== 'member' && (
              <Field label={t(change.type === 'team' ? 'ministry_name' : 'position')}>
                <Input
                  required
                  maxLength={100}
                  value={change.name}
                  onChange={(event) => {
                    update({ ...change, name: event.target.value });
                  }}
                />
              </Field>
            )}
            {change.type === 'team' && (
              <Checklist
                title={t('service_types')}
                choices={props.directory.types}
                selected={change.serviceTypeIds}
                onChange={(serviceTypeIds) => {
                  update({ ...change, serviceTypeIds });
                }}
              />
            )}
            {change.type === 'role' && (
              <Field label={t('default_needed')}>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={change.needed || ''}
                  onChange={(event) => {
                    update({ ...change, needed: Number(event.target.value) });
                  }}
                />
              </Field>
            )}
            {change.type === 'member' && team && (
              <MemberFields
                change={change}
                team={team}
                directory={props.directory}
                update={update}
                adding={props.initial.type === 'member' && !props.initial.userId}
              />
            )}
          </fieldset>
          {(stale || error) && (
            <Alert variant="destructive">{t(stale ? 'conflict' : (error ?? 'failed'))}</Alert>
          )}
          <DialogFooter>
            <Button
              disabled={guard.pending}
              variant="outline"
              onClick={() => {
                guard.dismiss();
              }}
            >
              {t('close')}
            </Button>
            <Button type="submit" disabled={stale} loading={guard.pending}>
              {t('save_team')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TeamRoster(props: { directory: MinistryDirectory; team: Team; edit: Edit }) {
  const { directory, team, edit } = props;
  const t = useTranslations('Planner');
  const members = new Map(team.members.map((row) => [row.userId, row]));
  const target = { id: team.id, version: team.version };
  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-heading-3">
          {t('team_members')} · {members.size}
        </h3>
        <Button
          variant="outline"
          disabled={members.size === directory.people.length}
          onClick={() => {
            edit({
              type: 'member',
              ...target,
              userId: '',
              generation: '',
              active: true,
              leader: false,
              positionIds: [],
            });
          }}
        >
          <UserPlusIcon aria-hidden="true" />
          {t('add_member')}
        </Button>
      </div>
      <ul className="divide-y divide-border">
        {directory.people.map((person) => {
          const member = members.get(person.userId);
          if (!member) {
            return null;
          }
          const name = person.name || t('unnamed');
          return (
            <li className="flex items-center gap-3 py-3" key={person.userId}>
              <Initials name={name} />
              <div className="grid min-w-0 flex-1 gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-heading-4">{name}</strong>
                  {member.leader && <Badge variant="secondary">{t('team_leader')}</Badge>}
                  {!member.active && <Badge variant="warning">{t('team_inactive')}</Badge>}
                </div>
                <span className="text-body-sm text-subtle-foreground">
                  {team.positions
                    .filter((row) => member.positionIds.includes(row.id))
                    .map((row) => row.name)
                    .join(' · ') || t('no_qualifications')}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('edit_team_entry', { name })}
                onClick={() => {
                  edit({ type: 'member', ...target, ...member, generation: person.generation });
                }}
              >
                <PencilIcon aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MinistryDetails(props: { directory: MinistryDirectory; team: Team; edit: Edit }) {
  const { directory, team, edit } = props;
  const { id, name, version, serviceTypeIds } = team;
  const t = useTranslations('Planner');
  const services = directory.types.filter((row) => serviceTypeIds.includes(row.id));
  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0">
          <h2 className="text-heading-2">{name}</h2>
          <p className="text-body-sm text-subtle-foreground">
            {services.map((row) => row.name).join(' · ') || t('no_team_services')}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            edit({ type: 'team', id, version, name, serviceTypeIds });
          }}
        >
          <PencilIcon aria-hidden="true" />
          {t('edit')}
        </Button>
      </div>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-heading-3">{t('team_positions')}</h3>
          <Button
            variant="outline"
            onClick={() => {
              edit({ type: 'role', id, version, name: '', needed: 1 });
            }}
          >
            <PlusIcon aria-hidden="true" />
            {t('add_position')}
          </Button>
        </div>
        <ul className="divide-y divide-border">
          {team.positions.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-2">
              <strong className="min-w-0 flex-1 text-heading-4">{row.name}</strong>
              <span className="text-body-sm">
                {t('default_needed')} · {row.needed}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('edit_team_entry', { name: row.name })}
                onClick={() => {
                  edit({
                    type: 'role',
                    id,
                    version,
                    name: row.name,
                    needed: row.needed,
                    positionId: row.id,
                  });
                }}
              >
                <PencilIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <TeamRoster {...props} />
    </div>
  );
}

export function MinistryWorkspace(props: {
  directory: MinistryDirectory;
  churchName: string;
  onSave: MinistryAction;
}) {
  const t = useTranslations('Planner');
  const [selected, setSelected] = useState<string>();
  const [change, setChange] = useState<MinistryChange>();
  const { directory } = props;
  const active = directory.teams.find((row) => row.id === selected) ?? directory.teams[0];
  return (
    <div className="@container grid min-w-0 gap-4 pb-6 wrap-anywhere" data-private="">
      <WorkspacePageHeader
        heading={t('ministries')}
        actions={
          <Button
            onClick={() => {
              setChange({
                type: 'team',
                id: crypto.randomUUID(),
                name: '',
                version: 0,
                serviceTypeIds: [],
              });
            }}
          >
            <PlusIcon aria-hidden="true" />
            {t('new_ministry')}
          </Button>
        }
      >
        {props.churchName}
      </WorkspacePageHeader>
      {active ? (
        <div className="grid max-w-5xl min-w-0 gap-5 @2xl:grid-cols-[minmax(10rem,1fr)_3fr]">
          <div className="flex min-w-0 flex-wrap content-start gap-1 @2xl:flex-col">
            {directory.teams.map((row) => (
              <Button
                key={row.id}
                variant="ghost"
                aria-pressed={active.id === row.id}
                className="justify-start text-start aria-pressed:bg-accent"
                onClick={() => {
                  setSelected(row.id);
                }}
              >
                {row.name}
              </Button>
            ))}
          </div>
          <MinistryDetails team={active} directory={directory} edit={setChange} />
        </div>
      ) : (
        <p className="text-body-sm text-subtle-foreground">{t('ministry_hint')}</p>
      )}
      {change && (
        <MinistryDialog
          directory={directory}
          initial={change}
          onClose={() => {
            setChange(undefined);
          }}
          onSave={async (edit) => {
            const result = await props.onSave(edit);
            if (result === 'ok') {
              setSelected(edit.id);
            }
            return result;
          }}
        />
      )}
    </div>
  );
}
