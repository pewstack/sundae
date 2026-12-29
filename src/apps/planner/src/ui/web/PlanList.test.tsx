import { fullPermissionSet } from '@sundae/libs/registry';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { plannerApp } from '../../AppDefinition';
import type {
  AgendaEntry,
  OverviewView,
  PlannerActions,
  PlannerSnapshot,
  PlannerView,
  PlanSummary,
} from '../../contracts';
import english from '../../locales/en.json';
import french from '../../locales/fr.json';
import russian from '../../locales/ru.json';
import swedish from '../../locales/sv.json';
import { newItem } from '../../Order';
import { plannerRights } from '../../permissions';
import { blankDraft, newPlan } from './DraftFixture';
import type { Library } from './MediaLibrary';
import { PlanList } from './PlanList';
import { PlannerWorkspace } from './PlannerWorkspace';
import type { Navigate } from './usePlanNavigation';

const admin = plannerRights(fullPermissionSet([plannerApp]));
const reader = plannerRights({ 'planner.plans': ['read'] });

const messages = { en: english, fr: french, ru: russian, sv: swedish };
const sunday = {
  id: 'sun',
  name: 'Sunday worship',
  version: 1,
  venue: 'Main hall',
  timezone: 'America/New_York',
  time: '09:00',
};
const evening = { ...sunday, id: 'evening', name: 'Evening prayer', time: '18:00' };
const plan: PlanSummary = {
  id: 'water',
  serviceTypeId: sunday.id,
  date: '2027-05-09',
  services: ['09:00', '11:00'],
  title: 'Living water',
  venue: 'Garden',
  series: 'Rivers',
  theme: '',
  coverage: { accepted: 8, required: 9 },
  cancelled: false,
};
const prayer: PlanSummary = {
  ...plan,
  id: 'prayer',
  serviceTypeId: evening.id,
  title: '',
  series: undefined,
  services: ['18:00'],
  cancelled: true,
  coverage: undefined,
};
const late: AgendaEntry = {
  planId: plan.id,
  serviceName: sunday.name,
  serviceTypeId: sunday.id,
  title: plan.title,
  date: plan.date,
  timezone: sunday.timezone,
  venue: sunday.venue,
  cancelled: false,
  kind: 'service',
  id: 'late',
  time: '11:00',
  label: '',
  page: 3,
};
const calendar = {
  month: '2027-05',
  day: plan.date,
  markers: ['2027-05-08', plan.date],
  agenda: [late],
};
const snapshot: PlannerSnapshot = {
  plans: [plan, prayer],
  types: [sunday, evening],
  timezone: sunday.timezone,
  hasNext: true,
  calendar,
};
const view: PlannerView = { tab: 'upcoming', page: 3, month: calendar.month, day: calendar.day };

function index(options: {
  snapshot?: PlannerSnapshot;
  view?: PlannerView;
  onNavigate?: Navigate;
  onOverview?: (view?: OverviewView) => void;
  library?: Library;
  rights?: typeof admin;
  locale?: keyof typeof messages;
}) {
  const locale = options.locale ?? 'en';
  const route = options.view ?? view;
  const handleOverview = options.onOverview;
  return (
    <IntlProvider locale={locale} messages={messages[locale]} timeZone="UTC">
      <div data-slot="workspace-content" style={{ maxHeight: 450, overflowY: 'auto' }}>
        <PlannerWorkspace
          workspaceKey={route.plan ?? 'list'}
          churchName="North"
          library={options.library}
          rights={options.rights ?? admin}
          view={route}
          snapshot={options.snapshot ?? snapshot}
          actions={{
            draft: blankDraft(evening),
            verify: vi
              .fn<PlannerActions['verify']>()
              .mockResolvedValue({ music: false, changed: false }),
            change: vi.fn<PlannerActions['change']>(),
          }}
          getMemberLink={() => ''}
          scheduleLink="/schedule"
          onOverview={handleOverview}
          onNavigate={options.onNavigate ?? vi.fn<Navigate>()}
          onRefresh={vi.fn<() => void>()}
          onTemplates={vi.fn<() => void>()}
        />
      </div>
    </IntlProvider>
  );
}

describe(PlanList, () => {
  const agenda: PlannerView = { tab: 'upcoming', page: 0 };
  const grouped: PlannerView = { ...agenda, groupBy: 'serviceType' };
  const featured = {
    ...plan,
    venue: 'Chapel',
    nextService: {
      serviceId: 'early',
      start: Date.parse('2027-05-09T13:00:00Z'),
      venue: 'Chapel',
      timezone: sunday.timezone,
      otherServices: [{ date: plan.date, time: '11:00' }],
      staffing: {
        vacancies: [{ id: 'speaker', name: 'Sound', services: ['11:00'], serviceId: 'late' }],
        requests: { count: 2, group: 'Worship team' },
      },
    },
  };
  const coming = {
    ...plan,
    id: 'well',
    title: 'At the well',
    date: '2027-05-16',
  };
  const services = { ...snapshot, plans: [featured, coming, prayer] };

  it('shows different months and service types in one date-ordered table by default', async () => {
    const december = { ...prayer, date: '2027-12-29' };
    const january = { ...coming, date: '2028-01-02' };
    await render(
      index({ view: agenda, snapshot: { ...services, plans: [featured, december, january] } }),
    );
    const table = page.getByRole('table', { name: 'Agenda' });

    await expect.element(page.getByRole('combobox', { name: 'Group by' })).toHaveValue('');
    await expect.element(page.getByRole('heading', { level: 2 })).not.toBeInTheDocument();
    await expect.element(table.getByRole('columnheader', { name: 'Date' })).toBeVisible();

    const rows = table.getByRole('row');

    expect(rows.all()).toHaveLength(4);
    await expect.element(rows.nth(1)).toHaveTextContent(/May 9, 2027.*Living water/u);
    await expect.element(rows.nth(2)).toHaveTextContent(/Dec 29, 2027.*Evening prayer/u);
    await expect.element(rows.nth(3)).toHaveTextContent(/Jan 2, 2028.*At the well/u);
  });

  it('groups across months by service type and keeps series details inside rows', async () => {
    await page.viewport(1440, 960);
    const weekly = { ...coming, title: '', series: undefined };
    const following = { ...weekly, id: 'following', date: '2027-06-06', series: 'Rivers' };
    await render(
      index({ view: grouped, snapshot: { ...services, plans: [featured, weekly, following] } }),
    );
    const table = page.getByRole('table', { name: 'Agenda' });
    const group = table.getByRole('button', { name: /Sunday worship.*3 plans/u });
    const row = table.getByRole('row', { name: /Sun, Jun 6.*Sunday worship/u });

    await expect.element(row.getByText('Garden')).toBeVisible();
    await expect.element(row.getByRole('progressbar')).toHaveAccessibleName('8/9 confirmed');
    await expect.element(table.getByText('Rivers')).not.toBeInTheDocument();

    await row.getByRole('button', { name: 'Plan details' }).click();

    await expect.element(table.getByText(/Sunday worship · Rivers/u)).toBeVisible();

    await group.click();

    await expect.element(group).toHaveAttribute('aria-expanded', 'false');
    await expect.element(table.getByText('Living water')).not.toBeVisible();
    await expect.element(row).not.toBeInTheDocument();

    await group.click();

    await expect.element(row).toBeVisible();
  });

  it('starts a plan for the selected type and returns focus to its group', async () => {
    await render(index({ view: grouped, snapshot: services }));
    const create = page.getByRole('button', { name: 'New plan for Sunday worship' });
    await create.click();
    const dialog = page.getByRole('form', { name: 'New plan' });

    await expect
      .element(dialog.getByRole('combobox', { name: 'Service type' }))
      .toHaveValue(sunday.id);

    await userEvent.keyboard('{Escape}');

    await expect.element(create).toHaveFocus();
  });

  it('keeps the page when switching to a single list and resets it when sorting dates', async () => {
    const onNavigate = vi.fn<Navigate>();
    const current = { ...grouped, page: 1 };
    const screen = await render(index({ view: current, snapshot: services, onNavigate }));
    const group = page.getByRole('combobox', { name: 'Group by' });
    await group.selectOptions('');
    const list = { ...agenda, page: 1 };

    expect(onNavigate).toHaveBeenLastCalledWith(list);

    await screen.rerender(index({ view: list, snapshot: services, onNavigate }));

    await expect.element(group).toHaveFocus();
    await expect
      .element(page.getByRole('button', { name: /New plan for/u }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole('row', { name: /At the well.*Sunday worship/u }))
      .toBeVisible();

    const date = page.getByRole('button', { name: 'Date', exact: true });
    await date.click();
    const descending = { ...list, sort: 'desc', page: 0 } as const;

    expect(onNavigate).toHaveBeenLastCalledWith(descending);

    await screen.rerender(index({ view: descending, snapshot: services, onNavigate }));

    await expect.element(date).toHaveFocus();
    await expect
      .element(page.getByRole('columnheader', { name: 'Date' }))
      .toHaveAttribute('aria-sort', 'descending');
  });

  it('opens the selected service team from the plan menu', async () => {
    const onNavigate = vi.fn<Navigate>();
    await render(index({ view: agenda, snapshot: services, onNavigate }));
    const next = page.getByRole('row', { name: /Next.*Living water/u });
    await next.getByRole('button', { name: 'Plan actions' }).click();
    await page.getByRole('menuitem', { name: 'Teams' }).click();

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({
      ...agenda,
      plan: plan.id,
      focusPlanId: plan.id,
      serviceId: 'early',
      panel: 'teams',
    });
  });

  it('opens the media library from the Services actions on a phone', async () => {
    await page.viewport(320, 720);
    const library: Library = {
      churchId: 'north',
      userId: 'user',
      search: vi.fn<Library['search']>().mockResolvedValue({ results: [], more: false }),
      upload: vi.fn<Library['upload']>(),
      change: vi.fn<Library['change']>(),
    };
    await render(index({ view: agenda, library }));
    await page.getByRole('button', { name: 'More actions' }).click();
    const menu = page.getByRole('dialog', { name: 'More actions' });
    await menu.getByRole('button', { name: 'Media library' }).click();

    await expect.element(page.getByRole('dialog', { name: 'Media library' })).toBeVisible();
    expect(library.search).toHaveBeenCalledExactlyOnceWith({ query: '', page: 0 });
  });

  it('opens the next service and links each action to the relevant panel', async () => {
    await page.viewport(1440, 960);
    const onNavigate = vi.fn<Navigate>();
    await render(index({ snapshot: services, view: agenda, onNavigate }));

    await expect
      .element(page.getByRole('heading', { name: 'Services', exact: true }))
      .toBeVisible();
    await expect
      .element(page.getByRole('tab', { name: 'Agenda' }))
      .toHaveAttribute('aria-selected', 'true');

    const next = page.getByRole('row', { name: /Next.*Living water/u });

    await expect.element(next.getByText('Chapel')).toBeVisible();
    await expect.element(page.getByText('Find a volunteer')).not.toBeInTheDocument();

    const following = page.getByRole('row', { name: /At the well/u });

    await expect.element(following.getByRole('progressbar')).toHaveAccessibleName('8/9 confirmed');

    const target = { ...agenda, plan: plan.id, focusPlanId: plan.id };
    await page.getByRole('button', { name: 'Open plan' }).click();

    expect(onNavigate).toHaveBeenLastCalledWith({ ...target, serviceId: 'early' });

    await next.getByRole('button', { name: 'Plan details' }).click();

    await expect.element(page.getByText('Sunday, May 9, 2027 · 09:00 · Chapel')).toBeVisible();
    await expect.element(page.getByText('Other times · 11:00')).toBeVisible();

    page
      .getByRole('button', { name: /Sound.*11:00.*Find a volunteer/u })
      .element()
      .focus();
    await userEvent.keyboard('{Enter}');

    expect(onNavigate).toHaveBeenLastCalledWith({
      ...target,
      panel: 'teams',
      positionId: 'speaker',
      serviceId: 'late',
    });

    await page.getByRole('button', { name: /2 requests.*Worship team/u }).click();

    expect(onNavigate).toHaveBeenLastCalledWith({ ...target, panel: 'teams' });
  });

  it('shows the local date of the next service for a multi-day plan', async () => {
    const overnight = {
      ...featured,
      date: '2027-04-30',
      services: ['09:00', '2027-05-01 · 23:30'],
      nextService: {
        ...featured.nextService,
        start: Date.parse('2027-05-02T03:30:00Z'),
        otherServices: [{ date: '2027-04-30', time: '09:00' }],
      },
    };
    await render(index({ view: agenda, snapshot: { ...services, plans: [overnight, coming] } }));

    await expect
      .element(page.getByRole('row', { name: /Sat, May 1, 2027.*Next.*23:30/u }))
      .toBeVisible();
  });

  it('opens the Sunday order on a phone after the Friday service ends', async () => {
    await page.viewport(320, 720);
    const onNavigate = vi.fn<Navigate>();
    const date = '2026-12-25';
    const start = Date.parse('2026-12-27T16:00:00Z');
    const weekend = {
      ...plan,
      venue: sunday.venue,
      date,
      services: ['09:00', '2026-12-27 · 11:00'],
      nextService: {
        serviceId: late.id,
        start,
        timezone: sunday.timezone,
        venue: sunday.venue,
        otherServices: [{ date, time: '09:00' }],
      },
    };
    const list = agenda;
    const screen = await render(
      index({
        view: list,
        rights: reader,
        snapshot: { ...snapshot, timezone: 'UTC', plans: [weekend] },
        onNavigate,
      }),
    );
    await page.getByRole('button', { name: 'Plan details' }).click();

    await expect
      .element(page.getByText('Sunday, December 27, 2026 · 11:00 · Main hall'))
      .toBeVisible();
    await expect.element(page.getByText('Other times · Dec 25, 2026 · 09:00')).toBeVisible();

    await page.getByRole('button', { name: 'Open plan', exact: true }).click();
    const detail = onNavigate.mock.calls[0]?.[0];

    expect(detail).toStrictEqual({
      ...list,
      plan: plan.id,
      focusPlanId: plan.id,
      serviceId: late.id,
    });

    const active = {
      ...newPlan(sunday),
      id: plan.id,
      date,
      title: plan.title,
      archived: false,
      cancelled: false,
      times: [
        { ...late, id: 'early', time: '09:00', dayOffset: 0 },
        { ...late, dayOffset: 2 },
      ],
      starts: { early: Date.parse('2026-12-25T14:00:00Z'), late: start },
      order: {
        targetMinutes: null,
        items: [{ ...newItem(), title: 'Baptism', duration: 480, serviceIds: [late.id] }],
      },
    };
    await screen.rerender(
      index({
        view: detail,
        rights: reader,
        snapshot: {
          ...snapshot,
          plans: [],
          active,
        },
      }),
    );
    const order = page.getByRole('tabpanel', { name: 'Order' });
    const picker = order.getByRole('combobox', { name: 'Service time' });

    await expect.element(picker).toHaveValue(late.id);

    const baptism = order.getByRole('row', { name: /Baptism/u });

    await expect.element(baptism.getByRole('cell', { name: /Dec 27.*11:00/u })).toBeVisible();
  });

  it('keeps filters and the selected date between Agenda and Calendar', async () => {
    const onNavigate = vi.fn<Navigate>();
    const onOverview = vi.fn<(options?: OverviewView) => void>();
    const filtered = {
      ...view,
      layout: 'agenda' as const,
      serviceTypeId: sunday.id,
      search: 'water',
    };
    const screen = await render(index({ view: filtered, onNavigate, onOverview }));
    page.getByRole('tab', { name: 'Agenda' }).element().focus();
    await userEvent.keyboard('{ArrowRight}');
    const next = { ...filtered, layout: 'calendar' as const };

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(next);

    await screen.rerender(index({ view: next, onNavigate, onOverview }));

    await expect.element(page.getByRole('tab', { name: 'Calendar' })).toHaveFocus();

    await userEvent.keyboard('{ArrowRight}');

    expect(onOverview).toHaveBeenCalledExactlyOnceWith({ serviceTypeId: sunday.id });
  });

  it.each(['en', 'fr', 'sv', 'ru'] as const)(
    'shows services without staffing controls to %s readers on a phone',
    async (locale) => {
      await page.viewport(320, 720);
      await render(
        index({
          locale,
          rights: reader,
          view: agenda,
          snapshot: { ...services, plans: [featured, coming] },
        }),
      );
      const labels = messages[locale].Planner;

      await expect.element(page.getByRole('button', { name: labels.open_plan })).toBeVisible();

      await page.getByRole('button', { name: labels.plan_details }).first().click();

      await expect
        .element(page.getByRole('list', { name: labels.needs_attention }))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole('option', { name: labels.archived }))
        .not.toBeInTheDocument();

      await page.getByRole('button', { name: labels.plan_actions }).first().click();

      await expect.element(page.getByRole('menuitem', { name: labels.open_plan })).toBeVisible();
      await expect
        .element(page.getByRole('menuitem', { name: labels.teams_tab }))
        .not.toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/Sound|Worship team|8\/9/u);
    },
  );

  it('keeps cancelled services reachable without featuring them or offering tasks', async () => {
    await render(
      index({ view: agenda, snapshot: { ...services, plans: [{ ...featured, cancelled: true }] } }),
    );

    await expect.element(page.getByRole('row', { name: /Living water.*Cancelled/u })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Open plan' })).not.toBeInTheDocument();

    await page.getByRole('button', { name: 'Plan details' }).click();

    await expect
      .element(page.getByRole('list', { name: 'Needs attention' }))
      .not.toBeInTheDocument();
  });

  it('shows assignments only when a reader gains scheduling access', async () => {
    const snapshotWithTasks = { view: agenda, snapshot: services };
    const screen = await render(index({ ...snapshotWithTasks, rights: reader }));
    await page.getByRole('button', { name: 'Plan details' }).first().click();

    await expect.element(page.getByText('Find a volunteer')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Sound|Worship team|8\/9/u);

    const scheduler = plannerRights({
      'planner.plans': ['read'],
      'planner.scheduling': ['read', 'write'],
    });
    await screen.rerender(index({ ...snapshotWithTasks, rights: scheduler }));

    await expect.element(page.getByText('Find a volunteer')).toBeVisible();
    await expect.element(page.getByText('Review requests')).not.toBeInTheDocument();
  });

  it('focuses the Agenda search and resets pagination when filtering', async () => {
    const onNavigate = vi.fn<Navigate>();
    await render(index({ view: { ...agenda, page: 1 }, onNavigate }));
    await page.getByRole('button', { name: 'Search plans' }).click();
    const field = page.getByRole('searchbox', { name: 'Title or series' });

    await expect.element(field).toHaveFocus();

    await field.fill('  water  ');
    await userEvent.keyboard('{Enter}');

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({ ...agenda, search: 'water' });
  });

  it('restores the paged search, collapsed groups, scroll and focused row after a detail remount', async () => {
    await page.viewport(1440, 960);
    const onNavigate = vi.fn<Navigate>();
    const list = { ...view, search: 'water' };
    const screen = await render(index({ view: list, onNavigate }));
    const group = page.getByRole('button', { name: evening.name, exact: true });
    const results = page.getByRole('tabpanel');
    const row = results.getByRole('button', { name: /Living water.*8\/9 confirmed/u });

    await expect
      .element(results.getByRole('button', { name: /Evening prayer.*Cancelled/u }))
      .toBeVisible();

    await group.click();

    await expect.element(group).toHaveAttribute('aria-expanded', 'false');
    await expect.element(row).toHaveTextContent('Rivers');
    await expect.element(row).toHaveTextContent('8/9 confirmed');

    row.element().focus();
    const content = row.element().closest('[data-slot="workspace-content"]');
    const scroll = content?.scrollTop;
    await userEvent.keyboard('{Enter}');
    const detail = { ...list, plan: plan.id, focusPlanId: plan.id, groupId: sunday.id };

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(detail);

    const active = {
      ...plan,
      version: 1,
      archived: false,
      scripture: '',
      notes: '',
      venue: sunday.venue,
      timezone: sunday.timezone,
      times: [{ ...late, dayOffset: 0 }],
      starts: {},
      order: { items: [], targetMinutes: null },
    };
    await screen.rerender(
      index({
        view: detail,
        snapshot: {
          types: snapshot.types,
          timezone: snapshot.timezone,
          plans: [],
          hasNext: false,
          active,
        },
        onNavigate,
      }),
    );

    await expect.element(page.getByRole('button', { name: 'Back to services' })).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    const back = { ...list, focusPlanId: plan.id, groupId: sunday.id };

    expect(onNavigate).toHaveBeenLastCalledWith(back);

    await screen.rerender(index({ view: back, onNavigate }));

    await expect.element(row).toHaveFocus();
    await expect.element(group).toHaveAttribute('aria-expanded', 'false');
    expect(content?.scrollTop).toBe(scroll);
    await expect.element(page.getByRole('searchbox')).toHaveValue('water');
  });

  it('follows a marked day to its first page only after explicit selection', async () => {
    await page.viewport(1440, 960);
    const onNavigate = vi.fn<Navigate>();
    const original = { ...view, page: 1, day: '2027-05-07' };
    const first = {
      ...snapshot,
      plans: [prayer],
      calendar: { ...calendar, day: original.day, agenda: [] },
    };
    const screen = await render(index({ view: original, snapshot: first, onNavigate }));
    const date = page.getByRole('button', { name: /Friday, May 7/u });
    date.element().focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');

    await expect
      .element(page.getByRole('button', { name: /Sunday, May 9.*scheduled events/u }))
      .toHaveFocus();

    await userEvent.keyboard('{Enter}');
    const selected = { ...original, day: plan.date };

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(selected);

    await screen.rerender(
      index({ view: selected, snapshot: { ...snapshot, plans: [prayer] }, onNavigate }),
    );

    expect(onNavigate).toHaveBeenLastCalledWith(view, { replace: true });

    await screen.rerender(index({ onNavigate }));

    await expect
      .element(
        page.getByRole('tabpanel').getByRole('button', { name: /Living water.*8\/9 confirmed/u }),
      )
      .toHaveFocus();

    await screen.rerender(index({ view: selected, onNavigate }));

    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  it('retains the page and available plans when a day has no events', async () => {
    const onNavigate = vi.fn<Navigate>();
    const screen = await render(index({ onNavigate }));
    await page.getByRole('button', { name: /Monday, May 10/u }).click();
    const selected = { ...view, day: '2027-05-10' };

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(selected);

    await screen.rerender(
      index({
        view: selected,
        snapshot: { ...snapshot, calendar: { ...calendar, day: selected.day, agenda: [] } },
        onNavigate,
      }),
    );

    await expect.element(page.getByText('Nothing scheduled for this day.')).toBeVisible();
    await expect
      .element(page.getByRole('button', { name: /Living water.*8\/9 confirmed/u }))
      .toBeVisible();
    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it('moves keyboard focus across month boundaries without selecting another day', async () => {
    const onNavigate = vi.fn<Navigate>();
    const screen = await render(index({ onNavigate }));
    page
      .getByRole('button', { name: /Monday, May 31/u })
      .element()
      .focus();
    await userEvent.keyboard('{ArrowRight}');
    const june = { ...view, month: '2027-06' };

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(june, { replace: true });

    await screen.rerender(
      index({
        view: june,
        snapshot: { ...snapshot, calendar: { ...calendar, month: june.month } },
        onNavigate,
      }),
    );

    await expect.element(page.getByRole('button', { name: /Tuesday, June 1,/u })).toHaveFocus();

    await userEvent.keyboard('{End}');

    await expect.element(page.getByRole('button', { name: /Saturday, June 5/u })).toHaveFocus();

    await userEvent.keyboard('{PageUp}');

    expect(onNavigate).toHaveBeenLastCalledWith(view, { replace: true });
  });

  it('opens the selected service from the phone agenda and returns focus on dismissal', async () => {
    await page.viewport(320, 720);
    const onNavigate = vi.fn<Navigate>();
    await render(index({ onNavigate }));
    const trigger = page.getByRole('button', { name: 'May 9, 2027', exact: true });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Plans calendar' });

    await expect.element(dialog.getByRole('button', { name: /Sunday, May 9/u })).toHaveFocus();

    await userEvent.keyboard('{Escape}');

    await expect.element(trigger).toHaveFocus();

    await trigger.click();

    await expect.element(dialog.getByText('America/New York')).toBeVisible();
    await expect
      .element(dialog.getByRole('link', { name: 'My schedule' }))
      .toHaveAttribute('href', '/schedule');

    await dialog.getByRole('button', { name: /11:00.*Sunday worship.*Main hall/u }).click();

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({
      ...view,
      plan: plan.id,
      groupId: sunday.id,
      focusPlanId: plan.id,
      serviceId: late.id,
    });
  });

  it('reveals a collapsed day result when leaving the phone calendar', async () => {
    await page.viewport(320, 720);
    await render(index({}));
    await page.getByRole('button', { name: sunday.name, exact: true }).click();
    await page.getByRole('button', { name: 'May 9, 2027', exact: true }).click();
    await page.getByRole('button', { name: 'Show plans' }).click();

    await expect
      .element(
        page.getByRole('tabpanel').getByRole('button', { name: /Living water.*8\/9 confirmed/u }),
      )
      .toHaveFocus();
  });

  it('resets paging once when switching date ranges and keeps the search and type', async () => {
    const onNavigate = vi.fn<Navigate>();
    const search = { ...view, serviceTypeId: sunday.id, search: 'water' };
    await render(index({ view: search, onNavigate }));
    await page.getByRole('combobox', { name: 'Plan dates' }).selectOptions('past');

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({ ...search, tab: 'past', page: 0 });
  });

  it('shows cross-day rehearsals and arrivals with their own time zones', async () => {
    const day = '2027-05-08';
    const events: AgendaEntry[] = [
      { ...late, id: 'practice', date: day, time: '19:00', kind: 'rehearsal' },
      { ...late, id: 'call', date: day, time: '23:30', kind: 'arrival', timezone: 'Europe/Paris' },
    ];
    await render(
      index({ snapshot: { ...snapshot, calendar: { ...calendar, day, agenda: events } } }),
    );
    const rail = page.getByRole('complementary');

    await expect
      .element(rail.getByRole('button', { name: /19:00.*Rehearsal.*America\/New York/u }))
      .toBeVisible();
    await expect
      .element(rail.getByRole('button', { name: /23:30.*Arrival.*Europe\/Paris/u }))
      .toBeVisible();
  });

  it('submits a trimmed search, resets paging and clears empty results', async () => {
    const onNavigate = vi.fn<Navigate>();
    const filtered = { ...view, serviceTypeId: sunday.id };
    const screen = await render(index({ view: filtered, onNavigate }));
    await page.getByRole('searchbox', { name: 'Title or series' }).fill('  Missing  ');
    await userEvent.keyboard('{Enter}');
    const search = { ...filtered, page: 0, search: 'Missing' };

    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(search);

    await screen.rerender(
      index({
        view: search,
        onNavigate,
        snapshot: { ...snapshot, plans: [], hasNext: false },
      }),
    );

    await expect.element(page.getByRole('heading', { name: 'No matching plans' })).toBeVisible();

    await page.getByRole('button', { name: 'Clear filters' }).click();

    expect(onNavigate).toHaveBeenLastCalledWith({ ...view, page: 0 });
  });

  it('distinguishes service setup from the empty reader list', async () => {
    const empty = { ...snapshot, plans: [], types: [], hasNext: false };
    const screen = await render(index({ snapshot: empty }));

    await expect.element(page.getByText('No service types yet')).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'New service type' })).toBeVisible();

    await screen.rerender(index({ snapshot: empty, rights: reader }));

    await expect.element(page.getByText(english.Planner.no_plans)).toBeVisible();
    await expect.element(page.getByText(english.Planner.no_plans_hint)).toBeVisible();
    await expect
      .element(page.getByRole('button', { name: 'New service type' }))
      .not.toBeInTheDocument();
  });

  it('omits coordinator and editing controls on a reader’s list', async () => {
    await render(
      index({
        rights: reader,
        view,
        snapshot: { ...snapshot, plans: [plan] },
      }),
    );

    await expect.element(page.getByRole('button', { name: /Living water/u }).last()).toBeVisible();
    await expect.element(page.getByText('Volunteers')).not.toBeInTheDocument();
    await expect.element(page.getByRole('option', { name: 'Archived' })).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: /New plan/u })).not.toBeInTheDocument();
  });

  it('opens Compare weeks and preselects the group and chosen date in New plan', async () => {
    const onOverview = vi.fn<(options?: OverviewView) => void>();
    await render(index({ onOverview }));
    await page.getByRole('tab', { name: 'Compare weeks' }).click();

    expect(onOverview).toHaveBeenCalledExactlyOnceWith({ serviceTypeId: undefined });

    await page.getByRole('button', { name: 'New plan for Evening prayer' }).click();
    const dialog = page.getByRole('form', { name: 'New plan' });

    await expect
      .element(dialog.getByRole('combobox', { name: 'Service type' }))
      .toHaveValue(evening.id);
    await expect.element(dialog.getByLabelText('Service date')).toHaveValue(view.day);
  });

  it.each(['fr', 'sv', 'ru'] as const)('starts the %s week on Monday', async (locale) => {
    await page.viewport(390, 720);
    await render(index({ locale }));
    const monday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
      new Date('2027-05-10'),
    );

    await expect.element(page.getByRole('columnheader').first()).toHaveTextContent(monday);
  });
});
