import { and, eq } from 'drizzle-orm';
import type { NoteOptions, PlanNote, PlannerChange, PlannerResult } from '../../contracts';
import { mayEditNote } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { plannerPlanTable as plan } from '../index';
import { configuration, planFilter } from './Access';
import { ministries } from './Ministries';
import type { ChurchScope } from './Volunteers';
import { roster } from './Volunteers';

type Viewer = ChurchScope & {
  userId?: string;
  rights: PlannerRights;
  config?: Pick<NoteOptions, 'categories' | 'version'> | null;
};

async function linkedTeams(scope: Viewer, serviceTypeId: string) {
  const accounts = scope.userId ? await roster(scope, [scope.userId]) : undefined;
  const teams = await ministries({ db: scope.db, churchId: scope.churchId, accounts });
  return [...teams.values()].filter((team) => team.serviceTypeIds.includes(serviceTypeId));
}

async function noteOptions(
  scope: Viewer,
  teams: Awaited<ReturnType<typeof linkedTeams>>,
): Promise<NoteOptions> {
  const { categories, version } = scope.config ?? (await configuration(scope));
  return {
    version,
    categories: categories.filter((category) => !category.archived),
    teams:
      scope.rights.canEditDetails || scope.rights.canEditOrder
        ? teams.map(({ id, name }) => ({ id, name }))
        : [],
  };
}

// Project the audience before constructing any client model. Team access is
// live even though the text and labels belong to a specific approved version.
export async function visibleNotes(
  scope: Viewer,
  source: {
    serviceTypeId: string;
    extraNotes: PlanNote[];
    published: boolean;
    cancelled: boolean;
  },
) {
  const { rights, userId } = scope;
  const { published, extraNotes, serviceTypeId } = source;
  const editing =
    !published && (rights.canEditDetails || rights.canEditOrder || rights.canUsePrivateNotes);
  if ((!editing || !scope.config?.categories.length) && !extraNotes.length) {
    return {};
  }
  const teams = await linkedTeams(scope, serviceTypeId);
  const joined = new Set(
    teams
      .filter((team) => team.members.some((person) => person.userId === userId && person.active))
      .map((team) => team.id),
  );
  const visible = extraNotes.filter((note) => {
    if (note.audience === 'private') {
      return !published && rights.canUsePrivateNotes;
    }
    if (
      note.audience === 'everyone' ||
      (!published && (rights.canPublish || mayEditNote(rights, note)))
    ) {
      return true;
    }
    return !source.cancelled && note.teamId && joined.has(note.teamId);
  });
  return {
    ...(visible.length && { extraNotes: visible }),
    ...(editing && { noteOptions: await noteOptions(scope, teams) }),
  };
}

export async function saveNote(
  scope: Viewer & { userId: string },
  change: Extract<PlannerChange, { type: 'note' }>,
): Promise<PlannerResult> {
  const { db, churchId, userId, rights } = scope;
  const { note, id, version, remove } = change;
  const target = and(
    eq(plan.churchId, churchId),
    eq(plan.id, id),
    eq(plan.version, version),
    eq(plan.archived, false),
    planFilter(plan, rights),
  );
  const [draft] = await db.select().from(plan).where(target).for('update');
  if (!draft) {
    return 'conflict';
  }
  const accounts = await roster({ db, churchId, lock: 'assignment' }, [userId]);
  const actor = accounts.get(userId);
  const previous = draft.extraNotes.find((row) => row.id === note.id);
  if (
    !actor ||
    !mayEditNote(actor.rights, note) ||
    (previous && (!mayEditNote(rights, previous) || !mayEditNote(actor.rights, previous)))
  ) {
    return 'unavailable';
  }
  const options = await noteOptions(scope, await linkedTeams(scope, draft.serviceTypeId));
  if (change.settingsVersion !== options.version) {
    return 'conflict';
  }
  const extraNotes = draft.extraNotes.filter((row) => row.id !== note.id);
  if (remove) {
    if (!previous) {
      return 'conflict';
    }
  } else {
    const category = options.categories.find((row) => row.id === note.categoryId);
    const team = options.teams.find((row) => row.id === note.teamId);
    if (
      !category ||
      (category.scope !== 'both' && category.scope !== (note.itemId ? 'item' : 'plan')) ||
      (note.itemId && !draft.order.items.some((item) => item.id === note.itemId)) ||
      (note.teamId && !team) ||
      extraNotes.length >= 200
    ) {
      return 'invalid';
    }
    extraNotes.push({ ...note, category: category.name, ...(team && { team: team.name }) });
  }
  await db
    .update(plan)
    .set({ extraNotes, version: version + 1 })
    .where(target);
  return 'ok';
}
