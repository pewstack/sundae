import { fullPermissionSet } from '@sundae/libs/registry';
import { IntlProvider } from 'use-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { plannerApp } from '../../AppDefinition';
import type {
  Candidate,
  CandidateAction,
  Plan,
  PlannerActions,
  PlannerView,
  ScheduleAction,
  Team,
  TeamPosition,
} from '../../contracts';
import messages from '../../locales/en.json';
import french from '../../locales/fr.json';
import { plannerRights } from '../../permissions';
import { newPlan } from './DraftFixture';
import { PlannerWorkspace } from './PlannerWorkspace';
import { ServiceTeam } from './Team';
import type { Navigate } from './usePlanNavigation';

const button = (name: string) => page.getByRole('button', { name, exact: true });
const admin = plannerRights(fullPermissionSet([plannerApp]));

const service = {
  id: 'sun',
  name: 'Sunday',
  version: 1,
  venue: '',
  timezone: 'UTC',
  time: '09:00',
};
const early = { id: 'early', kind: 'service', time: '09:00', dayOffset: 0, label: '' } as const;
const plan: Plan = {
  ...newPlan(service),
  title: 'Living water',
  date: '2027-05-09',
  version: 3,
  cancelled: false,
  archived: false,
  times: [early, { ...early, id: 'late', time: '11:00' }],
  starts: {},
  order: { items: [], targetMinutes: null },
};
const flags = { overlap: false, unavailable: false };
const grace = { userId: 'grace', name: 'Grace Park' };
const ben = { userId: 'ben', name: 'Ben Hall' };
const slides: TeamPosition = {
  ...flags,
  id: 'slides',
  name: 'Slides',
  group: 'Production',
  status: 'open',
  serviceId: null,
};
const target = { id: plan.id, version: plan.version, positionId: slides.id };
const verified = { music: false, changed: false };
const view: PlannerView = { plan: plan.id, tab: 'upcoming', page: 0, panel: 'teams' };
const linked = { ...view, positionId: slides.id };

function board(
  options: {
    team?: Team;
    times?: Plan['times'];
    positions?: TeamPosition[];
    version?: number;
    view?: PlannerView;
    automatic?: PlannerActions['automatic'];
    candidates?: CandidateAction;
    schedule?: ScheduleAction;
    verify?: PlannerActions['verify'];
    onNavigate?: Navigate;
    restricted?: boolean;
    rights?: typeof admin;
    locale?: 'en' | 'fr';
  } = {},
) {
  const active = {
    ...plan,
    times: options.times ?? plan.times,
    version: options.version ?? plan.version,
  };
  return (
    <IntlProvider
      locale={options.locale ?? 'en'}
      messages={options.locale === 'fr' ? french : messages}
      timeZone="UTC"
    >
      <PlannerWorkspace
        workspaceKey="north"
        churchName="North"
        rights={options.rights ?? admin}
        snapshot={{
          active,
          team: options.team ?? { positions: options.positions ?? [slides] },
          types: [service],
          timezone: 'UTC',
          plans: [],
          hasNext: false,
        }}
        view={options.view ?? view}
        actions={{
          verify: options.verify ?? vi.fn<PlannerActions['verify']>().mockResolvedValue(verified),
          schedule: options.restricted ? undefined : (options.schedule ?? vi.fn<ScheduleAction>()),
          automatic: options.automatic,
          candidates: options.candidates,
          change: vi.fn<PlannerActions['change']>(),
        }}
        onNavigate={options.onNavigate ?? vi.fn<Navigate>()}
        onRefresh={vi.fn<() => void>()}
        getMemberLink={() => ''}
        onTemplates={vi.fn<() => void>()}
      />
    </IntlProvider>
  );
}

describe(ServiceTeam, () => {
  beforeEach(async () => {
    await page.viewport(1440, 960);
  });

  it('reviews alternatives, applies the new suggestion and undoes it on a phone', async () => {
    await page.viewport(320, 680);
    const positions = [
      { ...slides, teamId: 'team', seat: 1 },
      { ...slides, id: 'two', teamId: 'team', seat: 2 },
    ];
    const seat = {
      planId: plan.id,
      date: plan.date,
      title: plan.title,
      timezone: plan.timezone,
      positionId: slides.id,
      name: slides.name,
      team: 'Production',
      seat: 1,
      times: [early],
      candidates: [
        { ...grace, workload: 0 },
        { ...ben, workload: 1, lastScheduled: '2027-04-04' },
      ],
    };
    const gap = { ...seat, positionId: 'two', seat: 2, candidates: [], gap: 'auto_limit' as const };
    const saved = { runId: 'applied', planIds: [plan.id] };
    const automatic = vi
      .fn<NonNullable<PlannerActions['automatic']>>()
      .mockResolvedValueOnce({
        fingerprint: 'first',
        seats: [{ ...seat, selected: grace.userId, reason: 'auto_lighter' }, gap],
      })
      .mockResolvedValueOnce({
        fingerprint: 'updated',
        seats: [{ ...seat, selected: ben.userId }, gap],
      })
      .mockResolvedValueOnce(saved)
      .mockResolvedValueOnce('ok');
    const pageView = await render(board({ positions, automatic }));
    await button('Auto-schedule').click();
    const dialog = page.getByRole('dialog');

    await expect.element(dialog.getByText(`${plan.date} · ${plan.title}`)).toBeVisible();
    await expect.element(dialog.getByRole('checkbox')).not.toBeInTheDocument();
    await expect.element(dialog).not.toHaveTextContent('24 plans');

    await button('Suggest volunteers').click();

    await expect
      .element(page.getByText('No available volunteer within monthly limits.'))
      .toBeVisible();
    await expect
      .element(page.getByText('Qualified and available for all listed times.', { exact: false }))
      .toBeVisible();
    await expect
      .element(page.getByText('Fewer nearby service days than the next match.'))
      .toBeVisible();

    await page.getByRole('combobox', { name: /Volunteer for .*Slides/u }).selectOptions(ben.userId);

    await expect.element(page.getByText('Last scheduled · 2027-04-04')).toBeVisible();

    await button('Assign volunteers').click();

    expect(automatic.mock.lastCall?.[0]).toStrictEqual({
      type: 'apply',
      fingerprint: 'updated',
      teamId: undefined,
      plans: [{ id: plan.id, version: plan.version }],
      choices: [{ positionId: slides.id, userId: ben.userId }],
    });

    await pageView.rerender(board({ positions, automatic, version: plan.version + 1 }));
    await button('Undo assignments').click();

    expect(automatic.mock.lastCall?.[0]).toStrictEqual({ ...saved, type: 'undo' });
    await expect.element(page.getByText('Assignments undone.')).toBeVisible();
  });

  it('opens a declined team position for signup alongside suggested replacements', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([
      { ...ben, ...flags },
      { ...grace, ...flags },
    ]);
    const positions: TeamPosition[] = [
      {
        ...slides,
        teamId: 'band',
        status: 'declined',
        volunteer: grace,
        declineReason: 'Away',
        signup: false,
      },
    ];
    await render(board({ positions, schedule, candidates, view: linked }));

    await expect.element(page.getByText('Reason for declining — Away')).toBeVisible();
    await expect
      .element(page.getByRole('heading', { name: 'Suggested replacements' }))
      .toBeVisible();

    await page.getByRole('button', { name: 'Open for signup' }).click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({ ...target, type: 'sheet', open: true });
  });

  it('counts shared positions once and distinguishes responses from open positions', async () => {
    const positions: TeamPosition[] = [
      slides,
      {
        ...slides,
        id: 'keys',
        group: undefined,
        name: 'Keys',
        status: 'accepted',
        volunteer: grace,
      },
      { ...slides, id: 'host', group: null, name: 'Host', status: 'assigned', volunteer: ben },
      { ...slides, id: 'bass', name: 'Bass', status: 'pending', serviceId: 'late' },
      { ...slides, id: 'sound', name: 'Sound', status: 'declined', serviceId: 'early' },
      { ...slides, id: 'door', name: 'Door', status: 'revoked', serviceId: 'early' },
    ];
    const onNavigate = vi.fn<Navigate>();
    const screen = await render(board({ positions, onNavigate }));
    const panel = page.getByRole('tabpanel', { name: 'Teams' });

    await expect.element(panel.getByRole('progressbar')).toHaveAccessibleName('1 of 6 confirmed');
    await expect.element(panel.getByText('1 open')).toBeVisible();
    await expect.element(panel.getByRole('region', { name: 'Ungrouped' })).toHaveTextContent('1/2');

    for (const label of [
      'Open',
      'Assigned · unsent',
      'Pending',
      'Confirmed',
      'Declined',
      'Access lost',
    ]) {
      const badge = panel.getByText(label, { exact: true });

      expect(badge.element().querySelector('svg')).toBeTruthy();
    }

    await expect.element(panel.getByText('GP')).toBeVisible();

    const filter = page.getByRole('combobox', { name: 'Filter by service time' });
    await filter.selectOptions('late');

    await expect.element(panel.getByRole('progressbar')).toHaveAccessibleName('1 of 4 confirmed');
    await expect.element(panel.getByText('Declined')).not.toBeInTheDocument();
    expect(onNavigate).toHaveBeenLastCalledWith(
      expect.objectContaining({ serviceId: 'late', panel: 'teams' }),
      { replace: true },
    );

    await filter.selectOptions('');

    await expect.element(panel.getByRole('progressbar')).toHaveAccessibleName('1 of 6 confirmed');

    await screen.rerender(board({ positions: [] }));

    await expect.element(panel.getByText('No positions required')).toBeVisible();
    await expect.element(panel.getByRole('progressbar')).not.toBeInTheDocument();
  });

  it('opens an ended position from its service link and keeps the full plan count', async () => {
    const candidates = vi.fn<CandidateAction>();
    const team: Team = {
      endedServiceIds: [early.id],
      positions: [
        { ...slides, serviceId: early.id, status: 'assigned', volunteer: grace },
        { ...slides, id: 'host', name: 'Host', status: 'accepted', volunteer: ben },
        { ...slides, id: 'sound', name: 'Sound', serviceId: 'late' },
      ],
    };
    const screen = await render(
      board({ team, candidates, view: { ...linked, serviceId: early.id } }),
    );
    const panel = page.getByRole('tabpanel', { name: 'Teams' });
    const picker = page.getByRole('complementary', { name: 'Slides' });

    await expect.element(picker.getByText('Grace Park')).toBeVisible();
    await expect.element(picker.getByText(messages.Planner.duty_ended)).toBeVisible();
    await expect
      .element(picker.getByRole('button', { name: 'Send request' }))
      .not.toBeInTheDocument();

    const clear = picker.getByRole('button', { name: 'Clear assignment' });

    await expect.element(clear).toBeEnabled();
    await expect.element(panel.getByRole('progressbar')).toHaveAccessibleName('1 of 2 confirmed');

    await userEvent.keyboard('{Escape}');
    const rail = page.getByRole('complementary', { name: 'Plan information' });

    await expect.element(rail.getByText('Production')).not.toBeInTheDocument();

    await rail.getByRole('button', { name: /1 of 3 confirmed/u }).click();

    await expect.element(panel.getByRole('progressbar')).toHaveAccessibleName('1 of 3 confirmed');
    await expect.element(rail.getByText('Teams', { exact: true })).not.toBeInTheDocument();

    await screen.rerender(board({ team: { ...team, withdrawOnly: true }, candidates }));

    await expect.element(panel.getByRole('progressbar')).toHaveAccessibleName('1 of 3 confirmed');
    await expect
      .element(panel.getByRole('button', { name: 'Add position' }))
      .not.toBeInTheDocument();
    expect(candidates).not.toHaveBeenCalled();
  });

  it('opens the requested group by keyboard and restores the rail and row on Escape', async () => {
    const schedule = vi.fn<ScheduleAction>();
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([]);
    await render(board({ view: { ...view, panel: 'order' }, schedule, candidates }));
    const rail = page.getByRole('complementary', { name: 'Plan information' });
    const production = rail.getByRole('button', { name: /Production/u });
    production.element().focus();
    await userEvent.keyboard('{Enter}');
    const panel = page.getByRole('tabpanel', { name: 'Teams' });

    await expect.element(panel.getByRole('button', { name: /^Production/u })).toHaveFocus();
    expect(candidates).not.toHaveBeenCalled();

    const row = panel.getByRole('button', { name: /Slides.*Open.*Assign/u });
    row.element().focus();
    await userEvent.keyboard('{Enter}');

    await expect.element(page.getByRole('heading', { name: 'Assign Slides' })).toHaveFocus();
    await expect.element(page.getByText('Production · 09:00, 11:00')).toBeVisible();

    const toggle = page.getByRole('button', { name: 'Plan information' });

    await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');

    await userEvent.keyboard('{Escape}');

    await expect.element(row).toHaveFocus();
    await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(candidates).toHaveBeenCalledExactlyOnceWith(target);
    expect(schedule).not.toHaveBeenCalled();
  });

  it('opens a phone dialog for only the exact authorized position and service', async () => {
    await page.viewport(320, 720);
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([]);
    const schedule = vi.fn<ScheduleAction>();
    const positions = [{ ...slides, serviceId: 'late' }];
    const options = { candidates, schedule, positions, locale: 'fr' } as const;
    const screen = await render(board({ ...options, view: linked, restricted: true }));

    await expect.element(page.getByRole('tab', { name: 'Équipes' })).not.toBeInTheDocument();

    async function missing(invalid: Partial<PlannerView>) {
      await screen.rerender(board({ ...options, view: { ...linked, ...invalid } }));

      await expect.element(page.getByText(french.Planner.position_missing)).toBeVisible();
      await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    }
    await missing({ positionId: 'gone' });
    await missing({ serviceId: 'early' });
    await missing({ serviceId: 'gone' });

    expect(candidates).not.toHaveBeenCalled();

    await screen.rerender(board({ ...options, view: { ...linked, serviceId: 'late' } }));
    const dialog = page.getByRole('dialog', { name: /Slides/u });

    await expect.element(dialog.getByText('Production · 11:00')).toBeVisible();
    await expect.element(dialog.getByText(french.Planner.no_candidates)).toBeVisible();

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');

    expect(dialog.element().contains(document.activeElement)).toBeTruthy();

    await userEvent.keyboard('{Escape}');
    const row = page.getByRole('button', { name: /Slides/u });

    await expect.element(row).toHaveFocus();
    expect(candidates).toHaveBeenCalledExactlyOnceWith(target);

    await row.getByText(french.Planner.assign_action).click();

    await expect.element(dialog).toBeVisible();
    expect(schedule).not.toHaveBeenCalled();
  });

  it('limits the volunteer picker to positions on teams the delegate leads', async () => {
    const rights = plannerRights({
      'planner.plans': ['read'],
      'planner.scheduling': ['read'],
      'planner.teamAssignments': ['write'],
    });
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([{ ...ben, ...flags }]);
    const options = { rights, candidates, view: linked };
    const position: TeamPosition = {
      ...slides,
      teamId: 'team',
      teamPositionId: 'role',
      seat: 1,
      volunteer: grace,
      status: 'assigned',
      led: true,
    };
    const screen = await render(board({ ...options, positions: [position] }));

    await expect.element(page.getByText('Assign', { exact: true })).not.toBeInTheDocument();

    const clear = page.getByRole('button', { name: 'Clear assignment' });

    await expect.element(page.getByRole('radio', { name: /Ben Hall/u })).toBeVisible();
    await expect.element(clear).toBeEnabled();
    await expect
      .element(page.getByRole('button', { name: 'Send request' }))
      .not.toBeInTheDocument();

    await screen.rerender(board({ ...options, positions: [{ ...position, led: false }] }));

    await expect.element(clear).not.toBeInTheDocument();
    await expect.element(page.getByRole('radio')).not.toBeInTheDocument();

    const open = { ...slides, teamId: 'team', led: true };
    const positions = [
      open,
      { ...open, id: 'sound', name: 'Sound', led: false },
      { ...open, id: 'host', name: 'Host', ended: true },
      { ...open, id: 'keys', name: 'Keys', unlinked: true },
    ];
    await screen.rerender(board({ rights, candidates, positions }));

    await expect.element(page.getByRole('button', { name: /Slides.*Assign/u })).toBeVisible();
    expect(page.getByText('Assign', { exact: true }).elements()).toHaveLength(1);
  });

  it('lets a request sender contact an assigned volunteer without changing the team', async () => {
    const candidates = vi.fn<CandidateAction>();
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const permissions = {
      'planner.plans': ['read'],
      'planner.scheduling': ['read'],
    } as const;
    const positions: TeamPosition[] = [{ ...slides, status: 'assigned', volunteer: grace }];
    const options = { view: linked, positions, candidates, schedule };
    const screen = await render(board({ ...options, rights: plannerRights(permissions) }));
    const send = page.getByRole('button', { name: 'Send request' });

    await expect.element(page.getByText('Grace Park').first()).toBeVisible();
    await expect.element(send).not.toBeInTheDocument();

    await screen.rerender(
      board({
        ...options,
        rights: plannerRights({
          ...permissions,
          'planner.requests': ['write'],
        }),
      }),
    );

    await expect.element(send).toBeVisible();
    await expect
      .element(
        page.getByRole('button', {
          name: /^(Add position|Clear assignment|Change team|Add item|More actions)$/u,
        }),
      )
      .not.toBeInTheDocument();

    await send.click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      ...target,
      type: 'request',
    });
    expect(candidates).not.toHaveBeenCalled();
  });

  it('assigns without sending and waits for a new snapshot for every request', async () => {
    const lookup = Promise.withResolvers<Candidate[]>();
    const candidates = vi.fn<CandidateAction>().mockReturnValue(lookup.promise);
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const options = { candidates, schedule, view: linked };
    const screen = await render(board(options));

    await expect.element(page.getByText('Loading volunteers…')).toBeVisible();

    lookup.resolve([
      { ...ben, ...flags, overlap: true },
      { ...grace, ...flags, lastScheduled: '2027-04-11' },
    ]);

    await expect
      .element(page.getByRole('radio').first())
      .toHaveAccessibleName(/Grace Park.*Last scheduled Apr 11, 2027/u);
    await expect
      .element(page.getByRole('radio').last())
      .toHaveAccessibleName('Ben Hall Overlapping assignment');

    const search = page.getByRole('searchbox');
    await search.fill('Maya');

    await expect.element(page.getByText('No matching volunteers.')).toBeVisible();

    await search.fill('PARK');

    await expect.element(page.getByRole('radio', { name: /Ben/u })).not.toBeInTheDocument();

    await page.getByRole('radio', { name: /Grace/u }).click();

    await expect.element(page.getByText('No request will be sent yet.')).toBeVisible();

    const assign = page.getByRole('button', { name: 'Assign volunteer' });
    await assign.click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      ...target,
      type: 'assign',
      userId: grace.userId,
      reviewedWarnings: flags,
    });
    await expect.element(assign).toBeDisabled();

    const send = page.getByRole('button', { name: 'Send request' });

    await expect.element(send).not.toBeInTheDocument();

    const current = { ...slides, volunteer: grace };
    const next = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    await screen.rerender(
      board({
        ...options,
        schedule: next,
        positions: [{ ...current, status: 'assigned' }],
        version: 4,
      }),
    );

    await expect.element(page.getByRole('progressbar')).toHaveAccessibleName('0 of 1 confirmed');
    await expect
      .element(page.getByRole('button', { name: /Slides.*Assigned · unsent/u }))
      .toBeVisible();

    await send.click();

    expect(next).toHaveBeenCalledExactlyOnceWith({ ...target, type: 'request', version: 4 });
    await expect.element(send).toBeDisabled();

    const pending: TeamPosition = {
      ...current,
      status: 'pending',
      lastSent: '2027-04-11T00:00:00Z',
    };
    await screen.rerender(
      board({
        ...options,
        positions: [{ ...pending, canRetry: true, delivery: 'failed' }],
        version: 5,
      }),
    );

    await expect.element(page.getByRole('progressbar')).toHaveAccessibleName('0 of 1 confirmed');
    await expect.element(page.getByText(/Email failed/u)).toBeVisible();

    await page.getByRole('button', { name: 'Retry email' }).click();

    expect(schedule).toHaveBeenLastCalledWith({ ...target, type: 'retry', version: 5 });

    await screen.rerender(
      board({
        ...options,
        positions: [{ ...pending, canRemind: true, delivery: 'sent' }],
        version: 6,
      }),
    );

    await expect.element(page.getByRole('button', { name: 'Retry email' })).not.toBeInTheDocument();

    await page.getByRole('button', { name: 'Send reminder' }).click();

    expect(schedule).toHaveBeenLastCalledWith({ ...target, type: 'remind', version: 6 });

    await screen.rerender(
      board({ ...options, positions: [{ ...current, status: 'accepted' }], version: 7 }),
    );

    await expect.element(page.getByRole('progressbar')).toHaveAccessibleName('1 of 1 confirmed');
    await expect
      .element(page.getByRole('button', { name: 'Send reminder' }))
      .not.toBeInTheDocument();
  });

  it('shows the provider deadline while email actions are unavailable', async () => {
    const pending: TeamPosition = {
      ...slides,
      volunteer: grace,
      status: 'pending',
      delivery: 'failed',
      lastSent: '2027-04-11T09:00:15Z',
      canRemind: false,
      canRetry: false,
      retryAt: '2027-04-11T09:01:15Z',
    };
    const screen = await render(board({ positions: [pending], view: linked }));
    const paused = page.getByText(/Email paused until .*9:01:15/u);
    const retry = page.getByRole('button', { name: 'Retry email' });

    await expect.element(paused).toBeVisible();
    await expect.element(retry).not.toBeInTheDocument();
    await expect
      .element(page.getByRole('button', { name: 'Send reminder' }))
      .not.toBeInTheDocument();

    await screen.rerender(
      board({ positions: [{ ...pending, canRetry: true, retryAt: undefined }], view: linked }),
    );

    await expect.element(paused).not.toBeInTheDocument();
    await expect.element(retry).toBeVisible();
  });

  it('keeps the search and reviewed volunteer when switching between panel and dialog', async () => {
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([
      { ...grace, ...flags, overlap: true },
      { ...ben, ...flags },
    ]);
    const schedule = vi.fn<ScheduleAction>();
    await render(board({ candidates, schedule, view: linked }));
    await page.getByRole('searchbox').fill('Grace');
    const person = page.getByRole('radio', { name: /Grace Park/u });
    await person.click();
    const review = page.getByRole('checkbox', { name: 'I’ve reviewed these conflicts' });
    await review.click();
    await page.viewport(390, 844);

    await expect.element(page.getByRole('dialog')).toBeVisible();
    await expect.element(page.getByRole('searchbox')).toHaveValue('Grace');
    await expect.element(person).toBeChecked();
    await expect.element(review).toBeChecked();

    await page.viewport(1440, 960);

    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(person).toBeChecked();
    await expect.element(page.getByRole('button', { name: 'Assign volunteer' })).toBeEnabled();
    expect(schedule).not.toHaveBeenCalled();
  });

  it('reaches the last volunteer and the assignment action by keyboard in a long list', async () => {
    const volunteers = Array.from({ length: 30 }, (_, index) => ({
      ...flags,
      name: `Volunteer ${index + 1}`,
      userId: String(index),
    }));
    const candidates = vi.fn<CandidateAction>().mockResolvedValue(volunteers);
    await page.viewport(320, 450);
    await render(board({ candidates, view: linked }));
    await page.getByRole('searchbox').click();
    await userEvent.keyboard('{Tab}{End}');
    const last = page.getByRole('radio', { name: /Volunteer 30/u });

    await expect.element(last).toHaveFocus();

    await userEvent.keyboard('{Space}');

    await expect.element(last).toBeChecked();

    await userEvent.keyboard('{Tab}');

    await expect.element(page.getByRole('button', { name: 'Assign volunteer' })).toHaveFocus();
  });

  it('requires review before assigning outside preferred weeks', async () => {
    const candidates = vi
      .fn<CandidateAction>()
      .mockResolvedValue([{ ...grace, ...flags, preferences: ['week_preference'] }]);
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    await render(board({ candidates, schedule, view: linked }));
    await page.getByRole('radio', { name: /Outside preferred weeks/u }).click();
    const assign = page.getByRole('button', { name: 'Assign volunteer' });

    await expect.element(assign).toBeDisabled();

    await page.getByRole('checkbox', { name: messages.Planner.review_conflicts }).click();
    await assign.click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      ...target,
      type: 'assign',
      userId: grace.userId,
      reviewedWarnings: { ...flags, preferences: ['week_preference'] },
    });
  });

  it('resets the selection and warning review when candidate availability changes', async () => {
    const candidates = vi
      .fn<CandidateAction>()
      .mockResolvedValueOnce([{ ...grace, ...flags, overlap: true }])
      .mockResolvedValue([{ ...grace, ...flags, unavailable: true }]);
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('conflict');
    await render(board({ candidates, schedule, view: linked }));
    const person = page.getByRole('radio', { name: /Grace Park/u });
    await person.click();
    const assign = page.getByRole('button', { name: 'Assign volunteer' });
    const review = page.getByRole('checkbox', { name: 'I’ve reviewed these conflicts' });

    await expect.element(assign).toBeDisabled();

    await review.click();

    await expect.element(assign).toBeEnabled();

    window.dispatchEvent(new Event('focus'));

    await expect.element(person).toHaveAccessibleName(/Availability conflict/u);
    await expect.element(person).not.toBeChecked();
    await expect.element(assign).toBeDisabled();

    await person.click();

    await expect.element(review).not.toBeChecked();

    await review.click();
    await assign.click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      ...target,
      type: 'assign',
      userId: grace.userId,
      reviewedWarnings: { overlap: false, unavailable: true },
    });
    await expect.element(page.getByText(messages.Planner.schedule_changed)).toBeVisible();
    await expect.element(person).not.toBeInTheDocument();
    await expect.element(page.getByText(messages.Planner.loading_people)).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Remove Slides' })).toBeDisabled();
  });

  it('excludes the current volunteer and submits reviewed warnings for a replacement', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const positions: TeamPosition[] = [{ ...slides, status: 'accepted', volunteer: ben }];
    const warnings = { overlap: true, unavailable: true };
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([
      { ...ben, ...flags },
      { ...grace, ...warnings },
    ]);
    await render(board({ positions, candidates, schedule, view: linked }));
    await page.getByRole('radio', { name: /Grace Park/u }).click();

    await expect.element(page.getByRole('radio', { name: 'Ben Hall' })).not.toBeInTheDocument();

    const replace = page.getByRole('button', { name: 'Replace volunteer' });

    await expect.element(replace).toBeDisabled();

    await page.getByRole('checkbox', { name: messages.Planner.review_conflicts }).click();
    await replace.click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      ...target,
      type: 'assign',
      userId: grace.userId,
      reviewedWarnings: warnings,
    });
  });

  it('removes candidate choices when lookup is withdrawn', async () => {
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([{ ...grace, ...flags }]);
    const team = { positions: [slides] };
    const screen = await render(board({ team, candidates, view: linked }));
    await page.getByRole('radio', { name: 'Grace Park' }).click();
    await screen.rerender(board({ team, view: linked }));

    await expect.element(page.getByText('Assign', { exact: true })).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Remove Slides' })).toBeVisible();
    await expect.element(page.getByRole('searchbox')).not.toBeInTheDocument();
    await expect.element(page.getByText(messages.Planner.loading_people)).not.toBeInTheDocument();
    await expect
      .element(page.getByRole('button', { name: 'Assign volunteer' }))
      .not.toBeInTheDocument();
  });

  it('ignores a late candidate list after a stale lookup', async () => {
    const lateLookup = Promise.withResolvers<Candidate[]>();
    const candidates = vi
      .fn<CandidateAction>()
      .mockReturnValueOnce(lateLookup.promise)
      .mockResolvedValueOnce(null);
    const positions = [slides, { ...slides, id: 'other', name: 'Sound' }];
    await render(board({ positions, candidates, view: linked }));

    await expect.element(page.getByText('Loading volunteers…')).toBeVisible();

    await page.getByRole('button', { name: /Sound/u }).click();
    lateLookup.resolve([{ ...grace, ...flags }]);

    await expect.element(page.getByText(messages.Planner.schedule_changed)).toBeVisible();
    await expect.element(page.getByRole('radio')).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Remove Sound' })).toBeDisabled();
    expect(candidates).toHaveBeenLastCalledWith({ ...target, positionId: 'other' });
  });

  it('hides private choices offline and removes the board after loss of access', async () => {
    await page.viewport(390, 720);
    const verify = vi
      .fn<PlannerActions['verify']>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(verified)
      .mockResolvedValueOnce(null);
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([{ ...grace, ...flags }]);
    await render(board({ verify, candidates, view: linked }));
    const dialog = page.getByRole('dialog');

    await expect.element(dialog.getByText('Grace Park')).toBeVisible();

    window.dispatchEvent(new Event('focus'));

    await expect.element(page.getByText(messages.Planner.disconnected)).toBeVisible();
    await expect.element(dialog).not.toBeInTheDocument();

    window.dispatchEvent(new Event('online'));

    await expect.element(dialog.getByText('Grace Park')).toBeVisible();

    window.dispatchEvent(new Event('focus'));

    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(page.getByText('Grace Park')).not.toBeInTheDocument();
    await expect.element(page.getByText('Slides')).not.toBeInTheDocument();
  });

  it('withdraws a revoked assignment without a warning payload and clears access on denial', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('unavailable');
    const positions: TeamPosition[] = [{ ...slides, status: 'revoked' }];
    await render(board({ view: linked, positions, schedule }));
    await page.getByRole('button', { name: 'Clear assignment' }).click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({ ...target, type: 'assign', userId: null });
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(page.getByRole('tab', { name: 'Teams' })).not.toBeInTheDocument();
  });

  it('selects nonconsecutive starts and an opt-in setup for a new position', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const times = [
      ...plan.times,
      { ...early, id: 'later', dayOffset: 1 },
      { ...early, id: 'setup', kind: 'setup' as const, optIn: true, time: '07:30' },
    ];
    await render(board({ schedule, times }));
    await page.getByRole('button', { name: 'Add position', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabelText('Position', { exact: true }).fill('Host');
    await dialog.getByRole('combobox', { name: 'Service time' }).selectOptions('multiple');
    await dialog.getByRole('checkbox', { name: '11:00' }).click();
    await dialog.getByRole('combobox', { name: /Setup/u }).selectOptions('true');
    await dialog.getByRole('button', { name: 'Add position' }).click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      type: 'position',
      name: 'Host',
      group: null,
      id: plan.id,
      version: plan.version,
      serviceId: null,
      serviceIds: ['early', 'later'],
      calls: { setup: true },
    });
  });

  it('opens the actual roster for a call from the time counts', async () => {
    const times = [
      ...plan.times,
      { ...early, id: 'setup', kind: 'setup' as const, optIn: true, time: '07:30' },
    ];
    const positions = [slides, { ...slides, id: 'host', name: 'Host', calls: { setup: true } }];
    await render(board({ positions, times }));
    await page.getByRole('button', { name: /Teams · Setup · 07:30/u }).click();
    const panel = page.getByRole('tabpanel', { name: 'Teams' });

    await expect.element(panel.getByRole('button', { name: /Host/u })).toBeVisible();
    await expect.element(panel.getByRole('button', { name: /Slides/u })).not.toBeInTheDocument();
    await expect
      .element(panel.getByRole('heading', { name: '0 of 1 confirmed', exact: true }))
      .toBeVisible();
  });

  it('changes only the assigned volunteer’s attendance before sending', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const times = [
      ...plan.times,
      { ...early, id: 'practice', kind: 'rehearsal' as const, time: '07:30' },
    ];
    const positions = [{ ...slides, status: 'assigned' as const, volunteer: grace }];
    await render(board({ schedule, times, positions, view: linked }));
    await page.getByText('Volunteer attendance').click();
    await page.getByRole('combobox', { name: /Rehearsal/u }).selectOptions('false');
    await page.getByRole('button', { name: 'Save times' }).click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      ...target,
      type: 'attendance',
      calls: { practice: false },
    });
  });

  it('keeps volunteer and team attendance editable for a calls-only position', async () => {
    const times = [
      ...plan.times,
      { ...early, id: 'teardown', kind: 'teardown' as const, time: '13:00' },
    ];
    const position: TeamPosition = {
      ...slides,
      teamId: 'team',
      status: 'assigned',
      volunteer: grace,
      serviceIds: [],
    };
    await render(board({ times, positions: [position] }));
    await page.getByRole('button', { name: /Slides.*Calls only/u }).click();
    await page.getByText('Volunteer attendance').click();

    await expect.element(button('Save times')).toBeEnabled();

    await page.getByText('Volunteer attendance').click();
    await page.getByText('Call times for Production').click();

    await expect.element(button('Save times')).toBeEnabled();

    await page.getByText('Position times').click();
    const option = page.getByRole('option', { name: 'Calls only' });

    await expect.element(option).toHaveProperty('selected', true);
  });

  it('adds linked positions without submitting an editable group label', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const ministries = [
      {
        name: 'Production',
        version: 2,
        id: 'team',
        positions: [{ id: 'sound', name: 'Sound', needed: 2 }],
      },
    ];
    await render(board({ schedule, team: { positions: [slides], ministries } }));
    const panel = page.getByRole('tabpanel', { name: 'Teams' });
    await panel.getByRole('button', { name: 'Add position', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabelText('Ministry team').selectOptions('team');
    await dialog.getByLabelText('Position', { exact: true }).selectOptions('sound');
    await dialog.getByRole('button', { name: 'Add position' }).click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      type: 'ministry',
      id: plan.id,
      version: plan.version,
      serviceId: null,
      teamId: 'team',
      teamVersion: 2,
      teamPositionId: 'sound',
    });
  });

  it('adds a position in the selected team and time and regroups by ID only', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const screen = await render(board({ schedule, view: { ...view, serviceId: 'late' } }));
    await page.getByRole('button', { name: 'Add position in Production' }).click();
    const dialog = page.getByRole('dialog');
    const group = dialog.getByLabelText('Team', { exact: true });

    await expect.element(group).toHaveValue('Production');
    await expect.element(group).toHaveAttribute('maxlength', '100');
    await expect
      .element(dialog.getByRole('combobox', { name: 'Service time' }))
      .toHaveValue('late');

    await dialog.getByRole('textbox', { name: 'Position', exact: true }).fill('Camera');
    await dialog.getByRole('button', { name: 'Add position' }).click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      id: plan.id,
      version: 3,
      type: 'position',
      name: 'Camera',
      group: 'Production',
      serviceId: 'late',
    });

    const assigned: TeamPosition = { ...slides, volunteer: grace, status: 'pending' };
    await screen.rerender(board({ schedule, view: linked, positions: [assigned], version: 4 }));
    await page.getByRole('button', { name: 'Change team' }).click();
    const input = page.getByLabelText('Team', { exact: true });
    await input.fill('   ');
    await page.getByRole('button', { name: 'Save team' }).click();

    expect(schedule).toHaveBeenLastCalledWith({
      ...target,
      version: 4,
      type: 'regroup',
      group: null,
    });

    await screen.rerender(
      board({ schedule, view: linked, positions: [{ ...assigned, group: null }], version: 5 }),
    );

    await expect
      .element(page.getByRole('region', { name: 'Ungrouped' }))
      .toHaveTextContent('Grace Park');

    await page.getByRole('button', { name: 'Change team' }).click();
    await input.fill(' Worship ');
    await page.getByRole('button', { name: 'Save team' }).click();

    expect(schedule).toHaveBeenLastCalledWith({
      ...target,
      version: 5,
      type: 'regroup',
      group: 'Worship',
    });
  });

  it('limits a rejected removal to the affected position', async () => {
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('position_in_use');
    const positions = [slides, { ...slides, id: 'camera', name: 'Camera' }];
    await render(board({ schedule, positions, view: linked }));
    await page.getByRole('button', { name: 'Remove Slides' }).click();

    expect(schedule).toHaveBeenCalledExactlyOnceWith({ ...target, type: 'remove' });
    await expect.element(page.getByText(messages.Planner.position_in_use)).toBeVisible();

    await userEvent.keyboard('{Escape}');

    await expect.element(page.getByRole('button', { name: /Slides/u })).toHaveFocus();

    await page.getByRole('button', { name: /Camera/u }).click();

    await expect.element(page.getByText(messages.Planner.position_in_use)).not.toBeInTheDocument();
  });
});
