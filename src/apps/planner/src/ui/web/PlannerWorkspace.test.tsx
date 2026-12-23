import { loadMessages } from '@sundae/app-songs/locales';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type {
  MusicActions,
  OverviewView,
  Plan,
  PlannerActions,
  PlannerSnapshot,
  PlannerView,
  ScheduleAction,
  Team,
} from '../../contracts';
import plannerMessages from '../../locales/en.json';
import french from '../../locales/fr.json';
import { serviceSummary } from '../../MultiWeek';
import { newItem } from '../../Order';
import { OverviewWorkspace } from './OverviewWorkspace';
import { newPlan } from './PlanFields';
import { PlannerWorkspace } from './PlannerWorkspace';

const messages = { ...plannerMessages, ...(await loadMessages('en')) };
const verified = { music: true, changed: false };
const service = {
  id: 'sun',
  name: 'Sunday',
  version: 1,
  venue: '',
  timezone: 'UTC',
  time: '10:00',
};
const late = { id: 'late', kind: 'service', dayOffset: 0, time: '11:30', label: '' } as const;
const active = {
  ...newPlan(service),
  title: 'Private plan',
  version: 3,
  cancelled: false,
  archived: false,
  starts: {},
  order: { items: [], targetMinutes: null },
};

const sunday: Plan = {
  ...active,
  title: 'Living water',
  series: 'Rivers',
  date: '2027-05-09',
  timezone: 'America/New_York',
  times: [
    { ...late, time: '11:00' },
    { ...late, id: 'early', time: '09:00' },
    { ...late, id: 'practice', time: '19:00', dayOffset: -1, kind: 'rehearsal' },
  ],
  starts: {
    early: Date.parse('2027-05-09T13:00:00Z'),
    late: Date.parse('2027-05-09T15:00:00Z'),
  },
  order: {
    targetMinutes: 55,
    items: [
      { ...newItem(), section: 'before', title: 'Countdown', duration: 90 },
      { ...newItem(), kind: 'heading', title: 'Gathering' },
      { ...newItem(), title: 'Welcome', duration: 480 },
      { ...newItem(), kind: 'song', title: 'Living hope', key: 'D', leader: 'Maya', duration: 300 },
      { ...newItem(), title: 'Message', duration: 1740 },
      { ...newItem(), title: 'Baptism', duration: 480, serviceIds: [late.id] },
      {
        ...newItem(),
        kind: 'song',
        title: 'Be thou my vision',
        duration: 300,
        cue: 'Start softly',
      },
      { ...newItem(), title: 'Blessing', duration: 180 },
      { ...newItem(), section: 'after', title: 'Walkout', duration: 60 },
    ],
  },
};

function workspace(
  verify: PlannerActions['verify'],
  options: {
    workspaceKey?: string;
    canEdit?: boolean;
    canPublish?: boolean;
    publishedDraft?: boolean;
    plans?: PlannerSnapshot['plans'];
    adjacent?: PlannerSnapshot['adjacent'];
    music?: PlannerActions['music'];
    locale?: 'en' | 'fr';
    requiresSongsToPublish?: boolean;
    plan?: Plan;
    hasNext?: boolean;
    view?: PlannerView;
    onNavigate?: (view: PlannerView) => void;
    onOverview?: (view?: OverviewView) => void;
    change?: PlannerActions['change'];
    team?: Team;
    schedule?: ScheduleAction;
  } = {},
) {
  const workspaceKey = options.workspaceKey ?? 'north';
  const canEdit = options.canEdit ?? true;
  const handleOverview = options.onOverview;
  return (
    <IntlProvider
      locale={options.locale ?? 'en'}
      messages={options.locale === 'fr' ? french : messages}
      timeZone="UTC"
    >
      <PlannerWorkspace
        workspaceKey={workspaceKey}
        churchName={workspaceKey}
        canEdit={canEdit}
        canPublish={options.canPublish ?? canEdit}
        view={options.view ?? { tab: 'upcoming', page: 0, plan: active.id }}
        snapshot={{
          active: options.plan ?? active,
          team: options.team,
          adjacent: options.adjacent,
          pendingChanges: options.view?.published ? undefined : [{ kind: 'first' }],
          publication:
            options.view?.published || options.publishedDraft
              ? {
                  author: 'Sam',
                  publishedAt: '2026-03-01T10:00:00Z',
                  serviceName: service.name,
                  changes: [{ kind: 'first' }],
                }
              : undefined,
          requiresSongsToPublish: options.requiresSongsToPublish,
          types: [service],
          timezone: 'UTC',
          plans:
            options.plans ?? (options.plan ? [{ ...options.plan, services: [service.time] }] : []),
          hasNext: options.hasNext ?? false,
        }}
        actions={{
          verify,
          change: options.change ?? vi.fn<PlannerActions['change']>(),
          schedule: options.schedule,
          music: options.music,
        }}
        getMemberLink={() => ''}
        onNavigate={options.onNavigate ?? vi.fn<(view: PlannerView) => void>()}
        onOverview={handleOverview}
        onRefresh={vi.fn<() => void>()}
        onTemplates={vi.fn<() => void>()}
      />
    </IntlProvider>
  );
}

describe(OverviewWorkspace, () => {
  it('links each published time to its own service', async () => {
    const times = [...active.times, late];
    const services = times.map((slot) =>
      serviceSummary({ slot, items: [], music: false, scripture: '' }),
    );
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <OverviewWorkspace
          churchName="North"
          overview={{
            period: { from: active.date, to: active.date },
            compare: false,
            types: [service],
            plans: [{ ...active, service: service.name, services }],
          }}
          onPeriod={vi.fn<() => void>()}
          planLink={(view) =>
            [view.published ? '/published' : '/draft', view.plan, view.serviceId].join('/')
          }
        />
      </IntlProvider>,
    );
    await expect
      .element(page.getByRole('link', { name: /11:30/u }))
      .toHaveAttribute('href', `/published/${active.id}/late`);
  });
});

describe(PlannerWorkspace, () => {
  it('opens only the selected plan and returns keyboard focus to its list row', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const list = { tab: 'upcoming', page: 2, serviceTypeId: service.id } as const;
    const options = { view: list, plan: sunday, onNavigate };
    const screen = await render(workspace(verify, options));
    await expect.element(page.getByRole('article')).not.toBeInTheDocument();
    const row = page.getByRole('button', { name: /Living water/u });
    row.element().focus();
    await userEvent.keyboard('{Enter}');
    const view = { ...list, plan: sunday.id, groupId: service.id, focusPlanId: sunday.id };
    expect(onNavigate).toHaveBeenCalledWith(view);

    await screen.rerender(workspace(verify, { ...options, view }));
    await expect.element(row).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Back to plans' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onNavigate).toHaveBeenLastCalledWith({
      ...list,
      groupId: service.id,
      focusPlanId: sunday.id,
      published: false,
    });
    await screen.rerender(workspace(verify, options));
    await expect.element(row).toHaveFocus();

    await screen.rerender(workspace(verify, { ...options, view: { ...list, plan: 'missing' } }));
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(page.getByText(sunday.title)).not.toBeInTheDocument();
  });

  it('navigates across pages using the authorized adjacent dates', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const view = {
      tab: 'past',
      page: 1,
      plan: sunday.id,
      serviceId: 'early',
      published: true,
    } as const;
    const summary = { ...sunday, services: ['09:00', '11:00'] };
    const plans = [{ ...summary, id: 'other', date: '2027-05-10' }];
    const adjacent = {
      previous: { ...summary, id: 'previous', date: '2027-05-02' },
      next: { ...summary, id: 'next', date: '2027-05-16' },
    };
    await render(workspace(verify, { view, plan: sunday, plans, adjacent, onNavigate }));
    await page.getByRole('button', { name: /Previous plan/u }).click();
    expect(onNavigate).toHaveBeenCalledWith({ ...view, plan: 'previous', serviceId: undefined });
    await page.getByRole('button', { name: /Next plan/u }).click();
    expect(onNavigate).toHaveBeenLastCalledWith({ ...view, plan: 'next', serviceId: undefined });
  });

  it('keeps the deep-linked panel and selected service while clearing obsolete targets', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const onOverview = vi.fn<(period?: OverviewView) => void>();
    const period = {
      from: sunday.date,
      to: '2027-05-30',
      serviceTypeId: service.id,
      series: 'Rivers',
      compare: true,
    };
    const view: PlannerView = {
      tab: 'upcoming',
      page: 0,
      plan: sunday.id,
      serviceId: 'late',
      panel: 'music',
      itemId: 'song',
      returnTo: { type: 'overview', ...period },
    };
    const adjacent = { next: { id: 'later', title: '', date: '2027-05-16' } };
    const options = { view, plan: sunday, onNavigate, onOverview, adjacent };
    const screen = await render(workspace(verify, options));
    const picker = page
      .getByRole('tabpanel', { name: 'Music' })
      .getByRole('combobox', { name: 'Service time' });
    await expect.element(picker).toHaveValue('late');
    await picker.selectOptions('early');
    const early = { ...view, serviceId: 'early', itemId: undefined };
    expect(onNavigate).toHaveBeenLastCalledWith(early, { replace: true });
    await screen.rerender(workspace(verify, { ...options, view: early }));
    await expect.element(picker).toHaveValue('early');
    await page.getByRole('button', { name: /Next plan/u }).click();
    expect(onNavigate).toHaveBeenLastCalledWith({ ...early, plan: 'later', serviceId: undefined });
    await page.getByRole('tab', { name: 'Order' }).click();
    expect(onNavigate).toHaveBeenLastCalledWith({ ...early, panel: 'order' }, { replace: true });
    await page.getByRole('button', { name: 'Back to overview' }).click();
    expect(onOverview).toHaveBeenCalledExactlyOnceWith(period);
  });

  it('falls back to Order when a linked panel is unavailable and drops its position on navigation', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const view: PlannerView = {
      tab: 'past',
      page: 1,
      plan: sunday.id,
      panel: 'teams',
      positionId: 'slides',
      serviceId: 'removed',
    };
    const screen = await render(workspace(verify, { view, plan: sunday, onNavigate }));
    const order = page.getByRole('tab', { name: 'Order' });
    await expect.element(order).toHaveAttribute('aria-selected', 'true');
    await expect.element(page.getByRole('tab', { name: 'Teams' })).not.toBeInTheDocument();
    await page.getByRole('tab', { name: 'Music' }).click();
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(
      {
        tab: 'past',
        page: 1,
        plan: sunday.id,
        panel: 'music',
      },
      { replace: true },
    );
    await screen.rerender(
      workspace(verify, {
        view: { tab: 'past', page: 1, plan: active.id, panel: 'music', published: true },
        canEdit: false,
      }),
    );
    await expect.element(order).toHaveAttribute('aria-selected', 'true');
    await expect.element(page.getByRole('tab', { name: 'Music' })).not.toBeInTheDocument();
  });

  it('aligns the shared order and changes only the later finish for a scoped baptism', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const screen = await render(workspace(verify, { plan: sunday }));
    const table = page.getByRole('table', { name: 'Order of service' });
    const row = (name: RegExp) => table.getByRole('row', { name });
    await expect.element(row(/Countdown/u)).toHaveTextContent(/08:58:30.*10:58:30/u);
    await expect.element(row(/Welcome/u)).toHaveTextContent(/09:00.*11:00/u);
    await expect.element(row(/Living hope/u)).toHaveTextContent(/09:08.*11:08.*D.*Maya/u);
    const baptism = row(/Baptism/u);
    await expect
      .element(baptism.getByRole('cell', { name: 'Not included at 09:00' }))
      .toHaveTextContent('—');
    await expect.element(baptism.getByRole('cell', { name: '11:42' })).toBeVisible();
    const closing = row(/Be thou my vision/u);
    await expect.element(closing).toHaveTextContent(/09:42.*11:50/u);
    const finish = row(/End of service/u);
    await expect.element(finish).toHaveTextContent(/09:50.*11:58/u);
    await expect.element(row(/Walkout/u)).toHaveTextContent(/09:50.*11:58/u);
    await expect.element(table.getByText('Total 50:00')).toBeVisible();
    await expect.element(table.getByText('Total 58:00')).toBeVisible();
    await expect.element(table.getByText('5:00 under target')).toBeVisible();
    await expect.element(table.getByText('3:00 over target')).toBeVisible();

    const items = sunday.order.items.filter((item) => item.title !== 'Baptism');
    const plan = { ...sunday, version: 4, order: { ...sunday.order, items } };
    await screen.rerender(workspace(verify, { plan }));
    await expect.element(baptism).not.toBeInTheDocument();
    await expect.element(finish).toHaveTextContent(/09:50.*11:50/u);
    await expect.element(closing).toHaveTextContent(/09:42.*11:42/u);
  });

  it('keeps the selected time across keyboard panel changes and exposes cues on demand', async () => {
    await page.viewport(320, 720);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    await render(workspace(verify, { plan: sunday }));
    const information = page.getByRole('button', { name: 'Plan information' });
    await expect.element(information).toHaveAttribute('aria-expanded', 'false');
    await information.click();
    await expect.element(information).toHaveAttribute('aria-expanded', 'true');
    const rail = page.getByRole('complementary');
    await expect.element(rail.getByText('May 8, 2027')).toBeVisible();
    const order = page.getByRole('tabpanel', { name: 'Order' });
    const notes = order.getByRole('button', { name: 'Notes for Be thou my vision' });
    await expect.element(notes).toHaveAttribute('aria-expanded', 'false');
    notes.element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(notes).toHaveAttribute('aria-expanded', 'true');
    await expect.element(order.getByText('Start softly')).toBeVisible();
    const picker = order.getByRole('combobox', { name: 'Service time' });
    await picker.selectOptions('late');
    page.getByRole('tab', { name: 'Order' }).element().focus();
    await userEvent.keyboard('{ArrowRight}');
    const music = page.getByRole('tabpanel', { name: 'Music' });
    const serviceTime = music.getByRole('combobox', { name: 'Service time' });
    await expect.element(serviceTime).toHaveValue('late');
    await expect
      .element(music.getByRole('button', { name: /Baptism/u }))
      .toHaveTextContent('11:42');
    await serviceTime.selectOptions('early');
    await expect.element(music.getByRole('button', { name: /Baptism/u })).not.toBeInTheDocument();
    await page.getByRole('tab', { name: 'Order' }).click();
    await expect.element(picker).toHaveValue('early');
    await expect.element(notes).toHaveAttribute('aria-expanded', 'true');
  });

  it('limits staffing and draft controls to authorized panels', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const schedule = vi.fn<ScheduleAction>();
    const position = { serviceId: null, overlap: false, unavailable: false };
    const team: Team = {
      volunteers: [],
      positions: [
        { ...position, id: 'one', name: 'Guitar', status: 'accepted' },
        { ...position, id: 'two', name: 'Slides', status: 'open' },
        { ...position, id: 'three', name: 'Bass', status: 'assigned' },
      ],
    };
    const options = { plan: sunday, canPublish: false, team, publishedDraft: true };
    const screen = await render(workspace(verify, options));
    const teams = page.getByRole('tab', { name: 'Teams' });
    const coverage = page.getByRole('button', { name: /1 of 3 confirmed/u });
    await expect.element(teams).not.toBeInTheDocument();
    await expect.element(coverage).not.toBeInTheDocument();
    await expect.element(page.getByText('Unpublished changes')).toBeVisible();
    await screen.rerender(workspace(verify, { ...options, schedule }));
    await expect.element(coverage).toHaveTextContent('1 open');
    await coverage.click();
    await expect.element(teams).toHaveFocus();
    await expect
      .element(page.getByRole('button', { name: 'Add position', exact: true }))
      .toBeVisible();
    const preview = page.getByRole('button', { name: 'Member preview' });
    await preview.click();
    await expect.element(page.getByRole('region', { name: 'Review changes' })).toHaveFocus();
    await expect.element(teams).not.toBeInTheDocument();
    await expect.element(coverage).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Edit order' })).not.toBeInTheDocument();
    await expect
      .element(page.getByRole('button', { name: 'Publish plan' }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole('tab', { name: 'Order' }))
      .toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Back to draft' }).click();
    await expect.element(preview).toHaveFocus();
    const view = { tab: 'upcoming', page: 0, published: true, plan: sunday.id } as const;
    await screen.rerender(workspace(verify, { ...options, schedule, view, canEdit: false }));
    await expect.element(teams).not.toBeInTheDocument();
    await expect.element(coverage).not.toBeInTheDocument();
    await expect
      .element(page.getByRole('button', { name: 'More actions' }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Open draft' })).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Share plan' })).toBeVisible();
    await expect.element(page.getByRole('tab', { name: 'Music' })).toBeVisible();
    expect(schedule).not.toHaveBeenCalled();
  });

  it('drops protected resources and sequences when Songs access is revoked', async () => {
    await page.viewport(1440, 960);
    const verify = vi
      .fn<PlannerActions['verify']>()
      .mockResolvedValue({ music: false, changed: false });
    const music: MusicActions = {
      rehearse: vi.fn<MusicActions['rehearse']>(),
      preferences: vi.fn<MusicActions['preferences']>(),
      lookup: vi.fn<MusicActions['lookup']>(),
      collections: vi.fn<MusicActions['collections']>(),
    };
    const song = {
      ...newItem(),
      kind: 'song' as const,
      title: 'Light',
      key: 'G',
      revisionId: 'revision',
      sequence: [0, 1],
      cue: 'Wait for piano',
      resource: 'https://example.org/chart',
    };
    const plan = { ...active, order: { ...active.order, items: [song] } };
    await render(workspace(verify, { plan, music }));
    const rail = page.getByRole('complementary');
    await rail.getByRole('button', { name: 'Resources' }).click();
    await expect.element(rail.getByRole('link')).toHaveAttribute('href', song.resource);
    await page.getByRole('button', { name: 'Notes for Light' }).click();
    const sequence = page.getByText('Section order · 1 → 2');
    await expect.element(sequence).toBeVisible();
    window.dispatchEvent(new Event('focus'));
    await expect.element(sequence).not.toBeInTheDocument();
    await expect.element(rail.getByText('Resources')).not.toBeInTheDocument();
    await expect.element(page.getByRole('link')).not.toBeInTheDocument();
    await expect.element(page.getByText('Wait for piano')).toBeVisible();
    expect(music.rehearse).not.toHaveBeenCalled();
  });

  it('selects the final service on a long French schedule and dates a midnight finish', async () => {
    await page.viewport(320, 720);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const times = Array.from({ length: 48 }, (_, index) => {
      const hour = String(Math.floor(index / 2)).padStart(2, '0');
      return { ...late, id: String(index), time: hour + (index % 2 ? ':30' : ':00') };
    });
    const plan = {
      ...active,
      date: sunday.date,
      title: 'Célébration du dimanche avec la communauté',
      times,
      starts: Object.fromEntries(
        times.map((slot) => [slot.id, Date.parse(`${sunday.date}T${slot.time}:00Z`)]),
      ),
      order: {
        items: [{ ...newItem(), title: 'Prédication', duration: 1805 }],
        targetMinutes: null,
      },
    };
    await render(workspace(verify, { plan, locale: 'fr' }));
    const select = page.getByRole('combobox', { name: french.Planner.service });
    await select.selectOptions('47');
    await expect.element(select).toHaveValue('47');
    const end = page.getByRole('row', { name: /Fin du culte/u });
    await expect.element(end).toHaveTextContent(/10 mai.*00:00:05/u);
    const columns = page.getByRole('button', { name: french.Planner.columns });
    await columns.click();
    const length = page.getByRole('menuitemcheckbox', { name: french.Planner.length });
    await expect.element(length).toHaveAttribute('aria-checked', 'true');
    await length.click();
    await expect.element(length).toHaveAttribute('aria-checked', 'false');
    await userEvent.keyboard('{Escape}');
    await expect.element(columns).toHaveFocus();
  });

  it('withdraws the published order before printing when verification denies access', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(null);
    const view = { tab: 'upcoming', page: 0, published: true, plan: sunday.id } as const;
    await render(workspace(verify, { view, plan: sunday, canEdit: false }));
    await page.getByRole('button', { name: 'Print full order' }).click();
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(page.getByRole('article')).not.toBeInTheDocument();
    expect(verify).toHaveBeenCalledOnce();
  });

  it('keeps focus on the service type when filtering resets the page', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const view = { tab: 'upcoming', page: 1 } as const;
    const screen = await render(workspace(verify, { view, plan: active, onNavigate }));
    const filter = page.getByRole('combobox', { name: 'Service type' });
    filter.element().focus();
    await userEvent.keyboard('{ArrowDown}');
    const filtered = { ...view, page: 0, serviceTypeId: service.id };
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({ ...filtered, published: undefined });

    const plan = { ...active, id: 'filtered' };
    await screen.rerender(workspace(verify, { view: filtered, plan, workspaceKey: plan.id }));
    await expect.element(filter).toHaveFocus();
  });

  it.each([
    { from: 0, to: 1, action: 'Next page', focus: 'Next page' },
    { from: 1, to: 2, action: 'Next page', focus: 'Previous page' },
    { from: 2, to: 1, action: 'Previous page', focus: 'Previous page' },
    { from: 1, to: 0, action: 'Previous page', focus: 'Next page' },
  ])('focuses $focus after moving from page $from to $to', async ({ from, to, action, focus }) => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    function list(index: number) {
      const plan = { ...active, id: `first-${index}` };
      return workspace(verify, {
        workspaceKey: plan.id,
        plan,
        view: { tab: 'upcoming', page: index },
        hasNext: index < 2,
        onNavigate,
      });
    }
    const screen = await render(list(from));
    const button = page.getByRole('button', { name: action });
    button.element().focus();
    await userEvent.keyboard('{Enter}');
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({
      tab: 'upcoming',
      page: to,
      plan: undefined,
    });

    await screen.rerender(list(to));
    await expect.element(page.getByRole('button', { name: focus })).toHaveFocus();
  });

  it.each([
    { role: 'editors', list: 'draft', canEdit: true, published: false },
    { role: 'readers', list: 'published', canEdit: false, published: true },
  ])('returns $role to the $list list on mobile', async ({ canEdit, published }) => {
    await page.viewport(320, 720);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const list = { tab: 'past', page: 2, serviceTypeId: service.id } as const;
    const view = { ...list, plan: active.id, serviceId: active.times[0]?.id, published: true };
    await render(workspace(verify, { canEdit, view, onNavigate }));
    await page.getByRole('button', { name: 'Back to plans' }).click();
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({
      ...list,
      plan: undefined,
      serviceId: undefined,
      published,
    });
  });

  it('opens the linked service in Order and Music and keeps it on the draft', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const song = { ...newItem(), kind: 'song' as const, title: 'Light', serviceIds: [late.id] };
    const plan = {
      ...active,
      times: [...active.times, late],
      starts: { [late.id]: Date.parse(`${active.date}T11:30:00Z`) },
      order: { items: [song], targetMinutes: null },
    };
    const view = {
      tab: 'upcoming',
      page: 0,
      plan: plan.id,
      serviceId: late.id,
      published: true,
    } as const;
    const screen = await render(workspace(verify, { plan, view, onNavigate }));
    const second = page.getByRole('button', { name: /11:30 – 11:30/u });
    await expect.element(second).toHaveAttribute('aria-pressed', 'true');
    await expect.element(page.getByText(song.title)).toBeVisible();
    await page.getByRole('tab', { name: 'Music' }).click();
    const music = page.getByRole('tabpanel', { name: 'Music' });
    await expect.element(music.getByRole('button', { name: /Light/u })).toHaveTextContent('11:30');
    await page.getByRole('button', { name: 'Open draft' }).click();
    expect(onNavigate).toHaveBeenNthCalledWith(1, { ...view, panel: 'music' }, { replace: true });
    expect(onNavigate).toHaveBeenLastCalledWith({ ...view, panel: 'music', published: false });

    await screen.rerender(workspace(verify, { plan, view: { ...view, serviceId: 'removed' } }));
    await expect.element(second).toHaveAttribute('aria-pressed', 'false');
    await expect
      .element(page.getByRole('button', { name: /10:00 –/u }))
      .toHaveAttribute('aria-pressed', 'true');
    await second.click();
    await expect.element(second).toHaveAttribute('aria-pressed', 'true');
  });

  it('limits an ended service to withdrawals while later services remain editable', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const early = { id: 'early', kind: 'service', dayOffset: 0, time: '08:00', label: '' } as const;
    const plan = { ...active, times: [early, ...active.times] };
    const team: Team = {
      endedServiceIds: [early.id],
      volunteers: [],
      positions: [
        {
          id: 'piano',
          name: 'Piano',
          serviceId: early.id,
          status: 'pending',
          overlap: false,
          unavailable: false,
        },
      ],
    };
    await render(workspace(verify, { plan, team, schedule }));
    await page.getByRole('tab', { name: 'Teams' }).click();
    await page.getByRole('button', { name: 'Add position', exact: true }).click();
    const select = page
      .getByRole('dialog', { name: 'Add position' })
      .getByRole('combobox', { name: 'Service time', exact: true });
    await expect.element(select).toHaveTextContent('10:00');
    await expect.element(select).not.toHaveTextContent('08:00');
    await userEvent.keyboard('{Escape}');
    await page.getByRole('button', { name: /Piano/u }).click();
    const volunteer = page.getByRole('searchbox', { name: 'Find a volunteer' });
    await expect.element(volunteer).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Clear assignment' }).click();
    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      type: 'assign',
      id: plan.id,
      version: plan.version,
      positionId: 'piano',
      userId: null,
    });
  });

  it('shows refreshed warnings before another send at the same draft version', async () => {
    const verify = vi
      .fn<PlannerActions['verify']>()
      .mockResolvedValue({ ...verified, changed: true });
    const schedule = vi
      .fn<ScheduleAction>()
      .mockResolvedValueOnce('conflict')
      .mockResolvedValue('ok');
    const volunteer = { userId: 'musician', name: 'Max' };
    const team = (unavailable: boolean): Team => ({
      volunteers: [volunteer],
      positions: [
        {
          id: 'piano',
          name: 'Piano',
          serviceId: null,
          volunteer,
          status: 'assigned',
          overlap: false,
          unavailable,
        },
      ],
    });
    const view = await render(workspace(verify, { team: team(false), schedule }));
    await page.getByRole('tab', { name: 'Teams' }).click();
    await page.getByRole('button', { name: /Piano/u }).click();
    const send = page.getByRole('button', { name: 'Send request' });
    await send.click();
    const warning = page.getByText(messages.Planner.schedule_changed);
    await expect.element(warning).toBeVisible();
    window.dispatchEvent(new Event('focus'));
    const changed = page.getByText(messages.Planner.version_changed);
    await expect.element(changed).toBeVisible();

    await view.rerender(workspace(verify, { team: team(true), schedule }));
    await expect.element(changed).not.toBeInTheDocument();
    await expect.element(warning).not.toBeInTheDocument();
    await expect.element(page.getByText(messages.Planner.date_conflict).first()).toBeVisible();
    expect(schedule).toHaveBeenCalledOnce();
    await send.click();
    expect(schedule).toHaveBeenCalledTimes(2);
  });

  it('limits a cancelled team to clearing the current assignment', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const volunteer = { userId: 'musician', name: 'Max' };
    const team: Team = {
      volunteers: [volunteer],
      positions: [
        {
          id: 'piano',
          name: 'Piano',
          serviceId: null,
          volunteer,
          status: 'pending',
          overlap: false,
          unavailable: false,
          canRetry: true,
        },
      ],
    };
    const view = await render(workspace(verify, { team, schedule }));
    await page.getByRole('tab', { name: 'Teams' }).click();
    await page.getByRole('button', { name: /Piano/u }).click();
    const retry = page.getByRole('button', { name: 'Retry email' });
    const select = page.getByRole('searchbox', { name: 'Find a volunteer' });
    await expect.element(retry).toBeVisible();
    await expect.element(select).toBeVisible();
    await expect.element(page.getByText('Max').first()).toBeVisible();

    await view.rerender(
      workspace(verify, {
        plan: { ...active, cancelled: true, version: 4 },
        team: { ...team, volunteers: [], withdrawOnly: true },
        schedule,
      }),
    );
    await expect.element(select).not.toBeInTheDocument();
    await expect.element(retry).not.toBeInTheDocument();
    const add = page.getByRole('button', { name: 'Add position', exact: true });
    await expect.element(add).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Clear assignment' }).click();
    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      type: 'assign',
      id: active.id,
      version: 4,
      positionId: 'piano',
      userId: null,
    });
  });

  it('waits for the saved draft before opening the order editor', async () => {
    await page.viewport(1024, 800);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const plan = { ...active, times: [...active.times, late] };
    const view = { tab: 'upcoming', page: 0, plan: plan.id, serviceId: late.id } as const;
    const options = { change, onNavigate, view, plan };
    const screen = await render(workspace(verify, options));
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await page.getByRole('textbox', { name: 'Notes' }).fill('Updated notes');
    const save = page.getByRole('button', { name: 'Save draft' });
    await save.click();
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(view);

    await screen.rerender(workspace(verify, { ...options, plan: { ...plan } }));
    await expect.element(save).toBeDisabled();
    const saved = { ...plan, version: plan.version + 1, notes: 'Updated notes' };
    await screen.rerender(workspace(verify, { ...options, plan: saved }));
    await expect.element(page.getByRole('button', { name: 'Edit plan' })).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Edit order' }).click();
    const second = page.getByRole('button', { name: /11:30 –/u });
    await expect.element(second).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Save order' }).click();
    expect(change).toHaveBeenLastCalledWith({
      type: 'order',
      id: saved.id,
      version: saved.version,
      order: saved.order,
    });
  });

  it('waits for the saved order before previewing and publishing it', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const screen = await render(workspace(verify, { change }));
    await page.getByRole('button', { name: 'Edit order' }).click();
    await page.getByRole('spinbutton', { name: /Target length/u }).fill('45');
    const save = page.getByRole('button', { name: 'Save order' });
    await save.click();
    const order = { ...active.order, targetMinutes: 45 };
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: active.id,
      version: active.version,
      order,
    });

    await screen.rerender(workspace(verify, { change, plan: { ...active } }));
    await expect.element(save).toBeDisabled();
    const plan = { ...active, version: active.version + 1, order };
    await screen.rerender(workspace(verify, { change, plan }));
    await page.getByRole('button', { name: 'Member preview' }).click();
    await expect.element(page.getByText('Target 45 min')).toBeVisible();
    await page.getByRole('button', { name: 'Publish plan' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish plan' }).click();
    expect(change).toHaveBeenLastCalledWith({
      type: 'publish',
      id: plan.id,
      version: plan.version,
      serviceTypeVersion: service.version,
      reviewedLeaders: [],
    });
  });

  it('closes the order editor when the refreshed plan arrives before save confirmation', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const confirmation = Promise.withResolvers<'ok'>();
    const change = vi.fn<PlannerActions['change']>().mockReturnValue(confirmation.promise);
    const screen = await render(workspace(verify, { change }));
    await page.getByRole('button', { name: 'Edit order' }).click();
    const save = page.getByRole('button', { name: 'Save order' });
    await save.click();

    const plan = { ...active, version: active.version + 1 };
    await screen.rerender(workspace(verify, { change, plan }));
    await expect.element(save).toBeDisabled();
    confirmation.resolve('ok');
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps unsaved changes and the original version on a failed order retry', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi
      .fn<PlannerActions['change']>()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValue('conflict');
    const screen = await render(workspace(verify, { change }));
    await page.getByRole('button', { name: 'Edit order' }).click();
    const target = page.getByRole('spinbutton', { name: /Target length/u });
    await target.fill('45');
    const save = page.getByRole('button', { name: 'Save order' });
    await save.click();
    await expect.element(page.getByText(messages.Planner.failed)).toBeVisible();

    const plan = { ...active, version: active.version + 1 };
    await screen.rerender(workspace(verify, { change, plan }));
    await save.click();
    await expect.element(page.getByText(messages.Planner.conflict)).toBeVisible();
    await expect.element(target).toHaveValue(45);
    await expect.element(save).toBeEnabled();
    expect(change).toHaveBeenCalledTimes(2);
    expect(change).toHaveBeenLastCalledWith({
      type: 'order',
      id: active.id,
      version: active.version,
      order: { ...active.order, targetMinutes: 45 },
    });
  });

  it('guides publishers when the preview hides rehearsal changes', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue({
      music: false,
      changed: false,
    });
    const view = await render(workspace(verify, { requiresSongsToPublish: true }));
    await page.getByRole('button', { name: 'Member preview' }).click();
    const warning = page.getByText(messages.Planner.songs_review_required);
    const publish = page.getByRole('button', { name: 'Publish plan' });
    await expect.element(warning).toBeVisible();
    await expect.element(publish).not.toBeInTheDocument();

    await view.rerender(workspace(verify, { requiresSongsToPublish: false }));
    await expect.element(warning).not.toBeInTheDocument();
    await expect.element(publish).toBeEnabled();
  });

  it('distinguishes repeated order controls by service, key and occurrence', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const song = { kind: 'song' as const, title: 'Light' };
    const reprise = { ...song, key: 'D', serviceIds: [late.id] };
    const items = [
      { ...newItem(), kind: 'placeholder' as const, section: 'before' as const },
      { ...newItem(), ...song, key: 'G', leader: 'Sam' },
      { ...newItem(), ...reprise },
      { ...newItem(), ...reprise },
      { ...newItem(), kind: 'placeholder' as const },
    ];
    const plan = { ...active, times: [...active.times, late], order: { ...active.order, items } };
    await render(workspace(verify, { plan }));
    await page.getByRole('button', { name: 'Edit order' }).click();
    const editor = page.getByRole('dialog', { name: 'Edit order' });
    const button = (name: string) => editor.getByRole('button', { name, exact: true });
    const first = 'All service times · Key G · Sam · Occurrence 1 of 3';
    const second = 'Only 11:30 · Key D · Occurrence 2 of 3';
    const third = 'Only 11:30 · Key D · Occurrence 3 of 3';
    await expect.element(button(`Edit item Light · ${first}`)).toBeVisible();
    await expect.element(button(`Move Light down · ${second}`)).toBeEnabled();
    await expect.element(button(`Options for Light · ${third}`)).toBeVisible();
    await expect
      .element(button('Edit item Unfilled song slot · All service times · Occurrence 2 of 2'))
      .toBeVisible();
    await button(`Move Light up · ${second}`).click();
    await expect
      .element(button('Edit item Light · Only 11:30 · Key D · Occurrence 1 of 3'))
      .toHaveFocus();
  });

  it('restores hidden edits in nested dialogs after access is verified', async () => {
    const retry = Promise.withResolvers<typeof verified>();
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    await render(workspace(verify));
    await page.getByRole('button', { name: 'Edit order' }).click();
    const length = page.getByRole('spinbutton', { name: /Target length/u });
    await length.fill('45');
    const order = length.element();
    await page.getByRole('button', { name: 'Add item' }).click();
    const title = page.getByRole('textbox', { name: 'Title' });
    await title.fill('Unsaved welcome');
    const item = title.element();
    verify
      .mockClear()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockReturnValueOnce(retry.promise);

    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText(messages.Planner.disconnected)).toBeVisible();
    await expect.element(page.getByText(active.title)).not.toBeVisible();
    await expect.element(order).not.toBeVisible();
    await expect.element(item).not.toBeVisible();
    window.dispatchEvent(new Event('pageshow'));
    expect(verify).toHaveBeenCalledTimes(2);
    await expect.element(item).not.toBeVisible();

    retry.resolve({ music: false, changed: true });
    await expect.element(title).toHaveValue('Unsaved welcome');
    await page.getByRole('button', { name: 'Add item' }).click();
    await expect.element(length).toHaveValue(45);
    await expect.element(page.getByText('Unsaved welcome')).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect.element(page.getByText(messages.Planner.version_changed)).toBeVisible();
  });

  it('drops hidden edits when the workspace changes during a retry', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const view = await render(workspace(verify));
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await page.getByRole('textbox', { name: 'Notes' }).fill('Private draft');
    const retry = Promise.withResolvers<typeof verified>();
    verify.mockRejectedValueOnce(new Error('Offline')).mockReturnValueOnce(retry.promise);
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText(messages.Planner.disconnected)).toBeVisible();
    await page.getByRole('button', { name: 'Refresh' }).click();
    await view.rerender(workspace(verify, { workspaceKey: 'south' }));
    retry.resolve(verified);
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await expect.element(page.getByRole('textbox', { name: 'Notes' })).toHaveValue('');
  });

  it('discards the editor on denial even when another check succeeds later', async () => {
    const delayed = Promise.withResolvers<typeof verified>();
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    await render(workspace(verify));
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Edit plan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit plan' }).element();
    verify.mockClear().mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(null);
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('pageshow'));
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(dialog).not.toBeInTheDocument();
    delayed.resolve(verified);
    await delayed.promise;
    window.dispatchEvent(new Event('focus'));
    expect(verify).toHaveBeenCalledTimes(2);
    await expect.element(page.getByText(active.title)).not.toBeInTheDocument();
  });
});
