import { fullPermissionSet } from '@sundae/libs/registry';
import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { plannerApp } from '../../AppDefinition';
import type {
  MailingActions,
  OrderItem,
  Overview,
  OverviewActions,
  OverviewPlan,
  OverviewRole,
  OverviewView,
  PlannerView,
  PlanTime,
} from '../../contracts';
import english from '../../locales/en.json';
import french from '../../locales/fr.json';
import russian from '../../locales/ru.json';
import swedish from '../../locales/sv.json';
import { filteredPlans, overviewMusic, roleCoverage, serviceSummary } from '../../MultiWeek';
import { newItem } from '../../Order';
import { plannerRights } from '../../permissions';
import { dateAtOffset } from '../../Schedule';
import { blankDraft } from './DraftFixture';
import type { OverviewFilters } from './OverviewControls';
import { OverviewWorkspace } from './OverviewWorkspace';

const admin = plannerRights(fullPermissionSet([plannerApp]));

const locales = { en: english, fr: french, ru: russian, sv: swedish };
const early: PlanTime = { id: 'early', kind: 'service', time: '09:00', dayOffset: 0, label: '' };
const late = { ...early, id: 'late', time: '11:00' };
const sunday = {
  name: 'Sunday worship',
  id: 'sun',
  venue: '',
  timezone: 'UTC',
  version: 1,
  time: early.time,
};
const period = { from: '2027-05-09', to: '2027-06-05', serviceTypeId: sunday.id };
const music: OrderItem[] = [
  { ...newItem(), kind: 'song', title: 'Light', key: 'G', id: 'shared' },
  {
    ...newItem(),
    kind: 'song',
    title: 'Living hope',
    key: 'D',
    id: 'response',
    placement: 'response',
    serviceIds: [late.id],
  },
  {
    ...newItem(),
    kind: 'placeholder',
    title: 'Final hymn',
    id: 'vacancy',
    placement: 'closing',
    serviceIds: [early.id],
  },
  {
    ...newItem(),
    kind: 'song',
    title: 'Reprise',
    section: 'after',
    id: 'extra',
    serviceIds: [late.id],
  },
];
const sound = { name: 'Sound', group: 'Production', serviceId: null };
const roles: OverviewRole[] = [
  { ...sound, id: 'first', status: 'accepted', volunteerName: 'Eli' },
  { ...sound, id: 'second', status: 'open' },
  { ...sound, id: 'third', status: 'open', serviceId: late.id },
  { ...sound, id: 'fourth', status: 'assigned', volunteerName: 'Ben', group: 'Worship' },
];

function summary(slot: PlanTime) {
  return serviceSummary({
    slot,
    items: music,
    music: false,
    positions: roles,
  });
}

const plan = {
  id: 'water',
  date: period.from,
  title: 'Living water',
  service: sunday.name,
  serviceTypeId: sunday.id,
  series: 'Living  rivers',
  season: 'Early  spring',
  speaker: 'Anna',
  scripture: 'John 4',
  theme: 'Water',
  timezone: sunday.timezone,
  music: overviewMusic(music),
  services: [summary(late), summary(early)],
  cancelled: false,
  coverage: roleCoverage(roles),
  draft: { version: 1, roleIndexes: [0] },
};
const prior = {
  ...plan,
  id: 'prior',
  date: '2027-05-02',
  title: 'Prior service',
  cancelled: true,
  coverage: undefined,
};
const next = { ...plan, id: 'next', date: '2027-05-16', title: 'Good soil', series: 'Harvest' };
type Fixture = Omit<Overview, 'plans' | 'columns'> & { plans: OverviewPlan[] };

const overview: Fixture = {
  period,
  compare: false,
  types: [sunday],
  canCopy: true,
  plans: [plan],
  team: {
    roles: [{ ...sound, time: null, serviceTypeId: sunday.id }],
    people: [
      {
        userId: 'private-id',
        name: 'Eli',
        dates: [period.from],
        assigned: 0,
        accepted: 1,
        pending: 0,
      },
    ],
  },
};

function link(view: PlannerView) {
  return `#${[view.plan, view.panel, view.serviceId, view.itemId, view.positionId].filter(Boolean).join('/')}`;
}

function matrix(options: {
  overview?: Fixture;
  columns?: OverviewPlan[];
  onColumn?: (id: string) => void;
  view?: OverviewView;
  rights?: typeof admin;
  onPeriod?: OverviewFilters['onPeriod'];
  actions?: OverviewActions;
  planLink?: typeof link;
  locale?: keyof typeof locales;
}) {
  const locale = options.locale ?? 'en';
  const data = options.overview ?? overview;
  const rights = options.rights ?? admin;
  const plans = data.plans.toSorted((a, b) => a.date.localeCompare(b.date));
  const columns = options.columns ?? filteredPlans(plans, options.view);
  const actions = options.actions ?? {
    batch: vi.fn<OverviewActions['batch']>(),
    copy: vi.fn<OverviewActions['copy']>(),
    sources: vi.fn<OverviewActions['sources']>().mockResolvedValue([plan.id, next.id]),
    choices: vi.fn<OverviewActions['choices']>().mockResolvedValue(music),
  };
  return (
    <IntlProvider locale={locale} messages={locales[locale]} timeZone="UTC">
      <OverviewWorkspace
        rights={rights}
        overview={{ ...data, plans, columns }}
        onColumn={options.onColumn ?? vi.fn<(id: string) => void>()}
        actions={rights.canCreate || rights.canEditOrder || rights.canAssign ? actions : undefined}
        view={options.view}
        churchName="North"
        planLink={options.planLink ?? link}
        onPeriod={options.onPeriod ?? vi.fn<OverviewFilters['onPeriod']>()}
      />
    </IntlProvider>
  );
}

describe(OverviewWorkspace, () => {
  it.each(['en', 'fr', 'ru', 'sv'] as const)(
    'discards a stale cell review on a phone in %s',
    async (locale) => {
      await page.viewport(320, 740);
      const labels = locales[locale].Planner;
      const staff = vi
        .fn<NonNullable<OverviewActions['matrix']>>()
        .mockResolvedValueOnce({
          fingerprint: 'review',
          seats: [
            {
              date: plan.date,
              title: plan.title,
              role: sound.name,
              timezone: plan.timezone,
              times: [early],
              candidates: [{ userId: 'eli', name: 'Eli', workload: 2 }],
            },
          ],
        })
        .mockResolvedValueOnce('conflict');
      const actions = {
        matrix: staff,
        batch: vi.fn<OverviewActions['batch']>(),
        copy: vi.fn<OverviewActions['copy']>(),
        sources: vi.fn<OverviewActions['sources']>(),
        choices: vi.fn<OverviewActions['choices']>(),
      };
      const services = plan.services.map((service) => ({
        ...service,
        roles: service.roles?.map((row) => ({ ...row, editable: row.id === 'second' })),
      }));
      await render(matrix({ locale, actions, columns: [{ ...plan, services }] }));
      await page.getByRole('table').getByRole('button', { name: labels.assign }).click();
      const dialog = page.getByRole('dialog');
      const confirm = dialog.getByRole('button', { name: labels.assign, exact: true });
      await expect.element(confirm).toBeDisabled();
      await dialog.getByLabelText(labels.find_volunteer).selectOptions('eli');
      await confirm.click();
      expect(staff).toHaveBeenLastCalledWith(
        {
          type: 'cell',
          plans: [{ id: plan.id, version: 1 }],
          positionId: 'second',
          sourceId: undefined,
        },
        { fingerprint: 'review', userId: 'eli' },
      );
      await expect.element(dialog.getByText(labels.schedule_changed)).toBeVisible();
      await expect.element(dialog.getByRole('combobox')).not.toBeInTheDocument();
      await expect.element(confirm).toBeDisabled();
    },
  );

  it('suggests volunteers only for selected current plans and discards a stale review', async () => {
    await page.viewport(1440, 960);
    const automatic = vi
      .fn<NonNullable<OverviewActions['automatic']>>()
      .mockResolvedValueOnce({ fingerprint: 'review', seats: [] })
      .mockResolvedValue('conflict');
    const actions = {
      automatic,
      batch: vi.fn<OverviewActions['batch']>(),
      copy: vi.fn<OverviewActions['copy']>(),
      sources: vi.fn<OverviewActions['sources']>(),
      choices: vi.fn<OverviewActions['choices']>(),
    };
    const team = {
      people: [],
      roles: [{ ...sound, teamId: 'team', time: null, serviceTypeId: sunday.id }],
    };
    await render(
      matrix({
        actions,
        overview: {
          ...overview,
          team,
          compare: true,
          plans: [
            { ...prior, cancelled: false },
            plan,
            { ...plan, id: 'gap', date: '2027-05-12' },
            next,
            { ...plan, id: 'cancelled', cancelled: true },
          ],
        },
      }),
    );
    const boxes = page.getByRole('table').getByRole('checkbox');
    expect(boxes.elements()).toHaveLength(3);
    await boxes.first().click();
    await boxes.nth(1).click();
    await boxes.last().click();
    await page.getByRole('button', { name: 'Auto-schedule' }).click();
    const gap = page.getByRole('dialog').getByRole('checkbox', { name: /2027-05-12/u });
    await gap.click();
    await page.getByRole('button', { name: 'Suggest volunteers' }).click();
    expect(automatic).toHaveBeenCalledExactlyOnceWith({
      type: 'review',
      plans: [
        { id: plan.id, version: 1 },
        { id: next.id, version: 1 },
      ],
      choices: [],
    });
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect.element(gap).not.toBeChecked();
    await page.getByRole('button', { name: 'Suggest volunteers' }).click();
    await expect.element(page.getByText(english.Planner.schedule_changed)).toBeVisible();
    await expect
      .element(page.getByRole('button', { name: 'Assign volunteers' }))
      .not.toBeInTheDocument();
  });

  it('aligns chronological dates and keeps same-day plans and service links distinct', async () => {
    await page.viewport(1440, 960);
    const evening = {
      ...plan,
      title: '',
      id: 'prayer',
      service: 'Evening prayer',
      serviceTypeId: 'prayer',
    };
    const planLink = vi.fn<typeof link>(link);
    const filters = { series: plan.series, season: plan.season };
    await render(
      matrix({
        overview: { ...overview, plans: [plan, evening, prior], compare: true },
        view: filters,
        planLink,
      }),
    );
    const table = page.getByRole('table', { name: 'Compare weeks' });
    const dates = table.getByRole('columnheader');
    await expect.element(dates.nth(1)).toHaveTextContent('May 2');
    await expect.element(dates.nth(2)).toHaveTextContent('May 9');
    await expect.element(dates.nth(3)).toHaveTextContent('May 9');
    await expect.element(table.getByText('Previous period')).toBeVisible();
    await expect.element(table.getByText('Cancelled')).toBeVisible();
    await expect
      .element(table.getByRole('link', { name: /Evening prayer/u }))
      .toHaveAttribute('href', '#prayer');
    await expect
      .element(table.getByRole('link', { name: '11:00' }).first())
      .toHaveAttribute('href', '#prior/late');
    expect(planLink).toHaveBeenCalledWith(
      expect.objectContaining({
        plan: prior.id,
        serviceId: late.id,
        published: false,
        returnTo: { type: 'overview', ...period, compare: true, ...filters },
      }),
    );
  });

  it('merges shared songs and preserves a later response, extra song and an earlier placeholder', async () => {
    await render(matrix({}));
    await expect
      .element(page.getByRole('link', { name: /Light/u }))
      .toHaveAttribute('href', '#water/order/early/shared');
    const response = page.getByRole('row', { name: /^Response/u });
    await expect.element(response).toHaveTextContent(/09:00.*—.*11:00.*Living hope.*D/u);
    await expect
      .element(response.getByRole('link'))
      .toHaveAttribute('href', '#water/order/late/response');
    const closing = page.getByRole('row', { name: /^Closing/u });
    await expect.element(closing).toHaveTextContent(/09:00.*Add song.*Final hymn.*11:00.*—/u);
    await expect
      .element(closing.getByRole('link'))
      .toHaveAttribute('href', '#water/order/early/vacancy');
    await expect
      .element(page.getByRole('link', { name: /Reprise/u }))
      .toHaveAttribute('href', '#water/order/late/extra');
    await expect
      .element(page.getByRole('row', { name: /^Music readiness/u }))
      .toHaveTextContent(/09:00.*1\/1.*11:00.*2\/3/u);
    await expect.element(page.getByText(/Charts pinned/u)).not.toBeInTheDocument();
  });

  it('links each shared song once when only the last of 48 services has another song', async () => {
    const times = Array.from({ length: 48 }, (_, index) => ({
      ...early,
      id: String(index),
      time: `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`,
    }));
    const items: OrderItem[] = Array.from({ length: 200 }, (_, index) => ({
      ...newItem(),
      kind: 'song',
      title: `Song ${index}`,
      id: `item-${index}`,
      serviceIds: index === 199 ? ['47'] : null,
    }));
    const services = times.map((slot) => serviceSummary({ slot, items, music: false }));
    await render(matrix({ columns: [{ ...plan, services, music: overviewMusic(items) }] }));
    const table = page.getByRole('table', { name: 'Compare weeks' });
    const songs = table.getByRole('link', { name: /^Song \d+/u });
    expect(songs.elements()).toHaveLength(200);
    await expect.element(songs.first()).toHaveAttribute('href', '#water/order/0/item-0');
    await expect.element(songs.nth(1)).toHaveAccessibleDescription('All service times');
    await expect.element(songs.last()).toHaveAttribute('href', '#water/order/47/item-199');
    await expect.element(songs.last()).toHaveAccessibleDescription('23:30');
    const readiness = table.getByRole('row', { name: /^Music readiness/u }).getByRole('link');
    expect(readiness.elements()).toHaveLength(48);
    await expect.element(readiness.last()).toHaveAttribute('href', '#water/music/47');
  });

  it('links the same song as an opening and an extra only at the applicable times', async () => {
    const middle = { ...early, id: 'middle', time: '10:00' };
    const items: OrderItem[] = [
      { ...newItem(), kind: 'placeholder', id: 'gap', serviceIds: [late.id, middle.id] },
      { ...newItem(), kind: 'song', title: 'Light', id: 'shared' },
    ];
    const services = [late, middle, early].map((slot) =>
      serviceSummary({ slot, items, music: false }),
    );
    await render(matrix({ columns: [{ ...plan, services, music: overviewMusic(items) }] }));
    const opening = page.getByRole('row', { name: /^Opening song/u });
    const shared = opening.getByRole('link', { name: 'Light' });
    await expect.element(shared).toHaveAttribute('href', '#water/order/early/shared');
    await expect.element(shared).toHaveAccessibleDescription('09:00');
    const gap = opening.getByRole('link', { name: 'Add song' });
    await expect.element(gap).toHaveAttribute('href', '#water/order/middle/gap');
    await expect.element(gap).toHaveAccessibleDescription('10:00 · 11:00');
    const extra = page.getByRole('row', { name: /^Additional songs/u }).getByRole('link');
    await expect.element(extra).toHaveAttribute('href', '#water/order/middle/shared');
    await expect.element(extra).toHaveAccessibleDescription('10:00 · 11:00');
  });

  it('shows a scheduled reading matching the plan scripture only at its service time', async () => {
    const reading: OrderItem = {
      ...newItem(),
      kind: 'reading',
      title: plan.scripture,
      serviceIds: [late.id],
    };
    const services = [early, late].map((slot) =>
      serviceSummary({ slot, items: [reading], music: false }),
    );
    await render(matrix({ columns: [{ ...plan, services, music: [] }] }));
    const scripture = page.getByRole('row', { name: /^Scripture John/u });
    await expect.element(scripture.getByRole('link')).toHaveAttribute('href', '#water');
    const row = page.getByRole('row', { name: /^Scripture reading/u });
    await expect.element(row).toHaveTextContent(/09:00.*—.*11:00.*John 4/u);
    await expect.element(row.getByRole('link')).toHaveAttribute('href', '#water/order/late');
  });

  it('keeps both Music links when different songs have matching readiness counts', async () => {
    const items: OrderItem[] = [early, late].map((slot) => ({
      ...newItem(),
      kind: 'song',
      title: 'Light',
      key: 'G',
      id: slot.id,
      serviceIds: [slot.id],
    }));
    const services = [early, late].map((slot) => serviceSummary({ slot, items, music: true }));
    await render(matrix({ columns: [{ ...plan, services, music: overviewMusic(items) }] }));
    const links = page.getByRole('row', { name: /^Music readiness/u }).getByRole('link');
    await expect.element(links.first()).toHaveAttribute('href', '#water/music/early');
    await expect.element(links.last()).toHaveAttribute('href', '#water/music/late');
    await expect.element(links.last()).toHaveAccessibleDescription(late.time);
  });

  it('keeps duplicate positions actionable and distinguishes an absent role from an opening', async () => {
    const vacant = {
      ...next,
      coverage: { required: 0, accepted: 0 },
      services: [{ ...summary(early), roles: [], coverage: { required: 0, accepted: 0 } }],
    };
    await render(matrix({ overview: { ...overview, plans: [plan, vacant] } }));
    const production = page.getByRole('row', { name: /Sound.*Production/u });
    await expect.element(production.getByRole('cell').last()).toHaveTextContent('—');
    await expect
      .element(production.getByRole('link', { name: /Eli.*Confirmed/u }))
      .toHaveAttribute('href', '#water/teams/early/first');
    const open = production.getByRole('link', { name: 'Open' });
    await expect.element(open.first()).toHaveAttribute('href', '#water/teams/early/second');
    await expect.element(open.last()).toHaveAttribute('href', '#water/teams/late/third');
    await expect
      .element(open.first())
      .toHaveAccessibleDescription('Production · Sound · All service times · Occurrence 2 of 2');
    await expect.element(open.last()).toHaveAccessibleDescription('Production · Sound · 11:00');
    await expect.element(production).toHaveTextContent(/09:00.*—.*11:00.*Open/u);
    await expect
      .element(page.getByRole('link', { name: /Ben.*Assigned · unsent/u }))
      .toHaveAttribute('href', '#water/teams/early/fourth');
    await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4');
    await expect.element(page.getByText('1 of 4 confirmed')).toBeVisible();
    await expect.element(page.getByText('No positions required')).toBeVisible();
    await page.getByRole('button', { name: 'Rows', exact: true }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Positions' }).click();
    await expect.element(production).not.toBeInTheDocument();
    await expect.element(page.getByText('1 of 4 confirmed')).toBeVisible();
  });

  it('restores a phone column, folded rows and focus after opening a position without writing', async () => {
    await page.viewport(320, 740);
    const actions = {
      batch: vi.fn<OverviewActions['batch']>(),
      copy: vi.fn<OverviewActions['copy']>(),
      sources: vi.fn<OverviewActions['sources']>().mockResolvedValue([plan.id, next.id]),
      choices: vi.fn<OverviewActions['choices']>().mockResolvedValue(music),
    };
    const options = { overview: { ...overview, plans: [plan, next] }, actions };
    const screen = await render(matrix(options));
    const forward = page.getByRole('button', { name: 'Next plan', exact: true });
    await expect.element(forward).toBeVisible();
    await expect.element(page.getByText(next.title)).not.toBeInTheDocument();
    await forward.click();
    await expect.element(page.getByText(plan.title)).not.toBeInTheDocument();
    const section = page.getByRole('button', { name: 'Music', exact: true });
    await section.click();
    await expect.element(page.getByRole('rowheader', { name: 'Response' })).not.toBeInTheDocument();
    const position = page.getByRole('link', { name: /Ben.*Assigned/u });
    position.element().addEventListener(
      'click',
      (event) => {
        event.preventDefault();
      },
      { once: true },
    );
    position.element().focus();
    await userEvent.keyboard('{Enter}');
    expect(actions.batch).not.toHaveBeenCalled();
    expect(actions.copy).not.toHaveBeenCalled();
    const saved = sessionStorage.getItem('planner.overviewPosition');
    expect(saved).toBeTruthy();
    expect(saved).not.toMatch(/Ben|Worship|fourth|Sound|private-id|Good soil|Harvest/u);
    await screen.rerender(<div />);
    await screen.rerender(matrix(options));
    await expect.element(position).toHaveFocus();
    await expect.element(position).toHaveAttribute('href', '#next/teams/early/fourth');
    await expect.element(section).toHaveAttribute('aria-expanded', 'false');
    await expect.element(page.getByText('Good soil', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Previous plan', exact: true }).click();
    await expect.element(page.getByText('Living water', { exact: true })).toBeVisible();
  });

  it('restores both scroll offsets to the same song in a wide comparison', async () => {
    await page.viewport(1200, 800);
    const plans = Array.from({ length: 7 }, (_, index) => ({
      ...plan,
      id: String(index),
      date: dateAtOffset(period.from, index),
    }));
    // Component tests run without the shell stylesheet. Supply a bounded scroll area.
    const content = (
      <div>
        <style>
          {
            'section[aria-label="Compare weeks"] { width: 650px; height: 280px; overflow: auto } thead svg { max-height: 32px }'
          }
        </style>
        {matrix({ overview: { ...overview, plans } })}
      </div>
    );
    const screen = await render(content);
    const region = page.getByRole('region', { name: 'Compare weeks' });
    const target = page.getByRole('link', { name: /Reprise/u }).last();
    const anchor = target.element();
    anchor.addEventListener(
      'click',
      (event) => {
        event.preventDefault();
      },
      { once: true },
    );
    anchor.scrollIntoView({ block: 'center', inline: 'center' });
    const { scrollLeft, scrollTop } = region.element();
    expect(scrollLeft).toBeGreaterThan(0);
    expect(scrollTop).toBeGreaterThan(0);
    anchor.focus({ preventScroll: true });
    await userEvent.keyboard('{Enter}');
    await screen.rerender(<div />);
    await screen.rerender(content);
    await expect.element(target).toHaveFocus();
    expect(region.element().scrollLeft).toBe(scrollLeft);
    expect(region.element().scrollTop).toBe(scrollTop);
  });

  it('expands longer schedules and keeps unassigned people available for rotation', async () => {
    const dates = Array.from({ length: 4 }, (_, index) => dateAtOffset(period.from, index * 7));
    const person = { name: 'Jo', userId: 'jo', dates, accepted: 4, pending: 0, assigned: 0 };
    const team = {
      roles: [{ ...sound, time: null, serviceTypeId: sunday.id }],
      people: [person, { ...person, name: 'Kai', userId: 'kai', dates: [], accepted: 0 }],
    };
    await render(matrix({ overview: { ...overview, team } }));
    await expect.element(page.getByText('4 days · 1 per week')).toBeVisible();
    const schedule = page.getByText(dates.join(' · '));
    await expect.element(schedule).not.toBeInTheDocument();
    const datesToggle = page.getByText('Service dates for Jo');
    datesToggle.element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(schedule).toBeVisible();
    await expect.element(datesToggle).toHaveFocus();
    const unassigned = page.getByText('Volunteers without assignments · 1');
    const name = page.getByText('Kai', { exact: true });
    await expect.element(name).not.toBeInTheDocument();
    await userEvent.keyboard('{Tab}');
    await expect.element(unassigned).toHaveFocus();
    await userEvent.keyboard(' ');
    await expect.element(name).toBeVisible();
    await unassigned.click();
    await expect.element(name).not.toBeInTheDocument();
    await page.getByRole('table').getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Rotate volunteers' }).click();
    await page.getByRole('checkbox', { name: 'Kai' }).click();
    await expect.element(page.getByRole('button', { name: 'Review dates' })).toBeEnabled();
  });

  it.each([
    { locale: 'en', frequency: '1 day · 0.25 per week', offset: /1 day from service/u },
    { locale: 'sv', frequency: '1 dag · 0,25 per vecka', offset: /1 dag från gudstjänsten/u },
  ] as const)('uses singular days for workloads and offsets in $locale', async (entry) => {
    const { locale, frequency, offset } = entry;
    const labels = locales[locale].Planner;
    const actions = {
      draft: blankDraft(sunday),
      batch: vi.fn<OverviewActions['batch']>().mockResolvedValue({
        fingerprint: 'review',
        dates: [{ date: period.from }],
        schedule: {
          timezone: 'UTC',
          venue: '',
          manual: 0,
          times: [{ ...early, kind: 'rehearsal', dayOffset: -1 }],
        },
      }),
      copy: vi.fn<OverviewActions['copy']>(),
      sources: vi.fn<OverviewActions['sources']>(),
      choices: vi.fn<OverviewActions['choices']>(),
    };
    await render(matrix({ actions, locale }));
    await expect.element(page.getByText(frequency)).toBeVisible();
    await page.getByRole('button', { name: labels.repeat_plans }).click();
    await page.getByRole('button', { name: labels.review_dates }).click();
    await expect.element(page.getByText(offset)).toBeVisible();
  });

  it('shows selection actions above the matrix and returns focus after clearing', async () => {
    await page.viewport(1200, 800);
    await render(matrix({ overview: { ...overview, plans: [plan, next] } }));
    const boxes = page.getByRole('table').getByRole('checkbox');
    await boxes.first().click();
    await boxes.last().click();
    const region = page.getByRole('region', { name: 'Compare weeks' });
    const bar = page.getByRole('region', { name: '2 plans selected' });
    expect(bar.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      region.element().getBoundingClientRect().top,
    );
    await page.getByRole('button', { name: 'Clear selection' }).click();
    await expect.element(bar).not.toBeInTheDocument();
    await expect.element(region).toHaveFocus();
  });

  it('reviews only checked dates across a gap and clears targets when filters change', async () => {
    await page.viewport(1440, 960);
    const last = { ...plan, id: 'last', title: 'The well', date: '2027-05-23' };
    const options = {
      ...overview,
      plans: [{ ...prior, cancelled: false }, plan, next, last],
      compare: true,
    };
    const targets = [
      { id: plan.id, version: 1 },
      { id: last.id, version: 1 },
    ];
    const preview = vi.fn<MailingActions['preview']>().mockResolvedValue({
      fingerprint: 'review',
      template: '',
      recipients: [
        { name: 'Eli', dates: [plan.date, last.date], overlap: false, unavailable: false },
      ],
    });
    const send = vi.fn<MailingActions['send']>().mockResolvedValue('ok');
    const actions = {
      batch: vi.fn<OverviewActions['batch']>().mockResolvedValue('failed'),
      copy: vi.fn<OverviewActions['copy']>(),
      sources: vi.fn<OverviewActions['sources']>().mockResolvedValue([plan.id, next.id, last.id]),
      choices: vi.fn<OverviewActions['choices']>().mockResolvedValue(music),
      mailing: { preview, send },
    };
    const screen = await render(matrix({ overview: options, actions }));
    const boxes = page.getByRole('table').getByRole('checkbox');
    const review = page.getByRole('button', { name: 'Review requests' });
    await expect.element(review).not.toBeInTheDocument();
    await boxes.last().click();
    boxes.first().element().focus();
    await userEvent.keyboard(' ');
    await expect.element(boxes.first()).toHaveFocus();
    await expect.element(boxes.first()).toBeChecked();
    await expect.element(boxes.nth(1)).not.toBeChecked();
    const bar = page.getByRole('region', { name: '2 plans selected' });
    await expect.element(bar).toHaveTextContent('May 9 and May 23 · All service times');
    await expect.element(page.getByText(/Accepted 1/u)).toBeVisible();
    await page.getByRole('button', { name: 'Copy selected items' }).click();
    expect(actions.sources).toHaveBeenCalledExactlyOnceWith(targets);
    const from = page.getByRole('combobox', { name: 'Copy from' });
    await expect.element(from).not.toHaveTextContent(prior.title);
    await expect.element(from).not.toHaveTextContent(next.title);
    await from.selectOptions(plan.id);
    const to = page.getByRole('combobox', { name: 'Append to' });
    await expect.element(to).not.toHaveTextContent(next.title);
    await expect.element(to).toHaveTextContent(last.title);
    await page.getByRole('button', { name: 'Close', exact: true }).first().click();
    await review.click();
    await page.getByRole('button', { name: 'Review recipients' }).click();
    expect(preview).toHaveBeenCalledExactlyOnceWith({ audience: 'request', plans: targets });
    expect(send).not.toHaveBeenCalled();
    await page.getByRole('button', { name: 'Send message' }).click();
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ audience: 'request', plans: targets, fingerprint: 'review' }),
    );
    await userEvent.keyboard('{Escape}');
    await page.getByRole('button', { name: 'Clear selection' }).click();
    await boxes.nth(1).click();
    const view = { series: plan.series };
    await screen.rerender(matrix({ overview: options, view, actions }));
    await expect.element(review).not.toBeInTheDocument();
    await expect.element(page.getByText(next.title)).not.toBeInTheDocument();
    await boxes.first().click();
    await boxes.last().click();
    await page.getByRole('button', { name: 'Rotate volunteers' }).click();
    await page.getByRole('checkbox', { name: 'Eli' }).click();
    await page.getByRole('button', { name: 'Review dates' }).click();
    expect(actions.batch.mock.calls).toStrictEqual([
      [expect.objectContaining({ type: 'rotate', ...period, plans: targets }), undefined],
    ]);
  });

  it('drops all checked targets when a selected service moves during review', async () => {
    await page.viewport(1200, 800);
    const options = { ...overview, plans: [plan, next] };
    const screen = await render(matrix({ overview: options }));
    const checks = page.getByRole('table').getByRole('checkbox');
    await checks.first().click();
    await checks.last().click();
    await page.getByRole('button', { name: 'Rotate volunteers' }).click();
    const moved = { ...next, date: '2027-05-17' };
    await screen.rerender(matrix({ overview: { ...options, plans: [plan, moved] } }));
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(checks.first()).not.toBeChecked();
    await expect.element(checks.last()).not.toBeChecked();
  });

  it('copies from another page and discards a late response from an earlier selection', async () => {
    await page.viewport(1440, 960);
    const pending = Promise.withResolvers<typeof music>();
    const slot = { ...newItem(), kind: 'placeholder' as const, title: 'Hymn', times: ['09:00'] };
    const actions = {
      batch: vi.fn<OverviewActions['batch']>(),
      copy: vi.fn<OverviewActions['copy']>().mockResolvedValue('ok'),
      sources: vi.fn<OverviewActions['sources']>().mockResolvedValue(['0', '12']),
      choices: vi
        .fn<OverviewActions['choices']>()
        .mockReturnValueOnce(pending.promise)
        .mockResolvedValueOnce([
          { ...slot, id: 'other', placement: 'response' },
          { ...slot, id: 'item', placement: 'closing' },
        ]),
    };
    const plans = Array.from({ length: 13 }, (_, index) => ({
      ...plan,
      id: String(index),
      date: dateAtOffset(period.from, index),
      draft: { version: index + 1, roleIndexes: [0] },
    }));
    const options = { overview: { ...overview, plans }, actions };
    const screen = await render(matrix({ ...options, columns: plans.slice(0, 12) }));
    await page.getByRole('table').getByRole('checkbox').first().click();
    await screen.rerender(matrix({ ...options, columns: plans.slice(12), view: { column: '12' } }));
    await page.getByRole('table').getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Copy selected items' }).click();
    expect(actions.choices).not.toHaveBeenCalled();
    const from = page.getByRole('combobox', { name: 'Copy from' });
    await from.selectOptions('12');
    await expect.element(page.getByText('Loading items…')).toBeVisible();
    await from.selectOptions('0');
    expect(actions.choices).toHaveBeenLastCalledWith({ id: '0', version: 1 });
    await act(async () => {
      pending.resolve(music);
      await pending.promise;
    });
    await expect.element(page.getByRole('checkbox', { name: /Light/u })).not.toBeInTheDocument();
    await page.getByRole('combobox', { name: 'Append to' }).selectOptions('12');
    await expect
      .element(page.getByRole('checkbox', { name: /Hymn.*Response.*09:00/u }))
      .toBeVisible();
    await page.getByRole('checkbox', { name: /Hymn.*Closing.*09:00/u }).click();
    await page.getByRole('button', { name: 'Append items · 1' }).click();
    expect(actions.copy).toHaveBeenCalledWith({
      source: { id: '0', version: 1 },
      destination: { id: '12', version: 13 },
      items: ['item'],
    });
  });

  it('preserves filters on period changes and clears a series-only empty result once', async () => {
    const onPeriod = vi.fn<OverviewFilters['onPeriod']>();
    await render(matrix({ view: { series: 'Unknown' }, onPeriod }));
    await expect.element(page.getByText('No matching plans')).toBeVisible();
    await page.getByRole('button', { name: 'Next period' }).click();
    expect(onPeriod).toHaveBeenLastCalledWith(
      { ...period, from: '2027-06-06', to: '2027-07-03' },
      false,
    );
    await page.getByRole('button', { name: 'Compare with previous period' }).click();
    expect(onPeriod).toHaveBeenLastCalledWith(period, true);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    expect(onPeriod).toHaveBeenLastCalledWith(period, false, {});
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.getByLabelText('Sermon series').selectOptions('Living  rivers');
    await page.getByLabelText('Season', { exact: true }).selectOptions('Early  spring');
    await page.getByLabelText('Through').fill('2027-06-01');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    expect(onPeriod).toHaveBeenLastCalledWith({ ...period, to: '2027-06-01' }, false, {
      series: 'Living  rivers',
      season: 'Early  spring',
    });
  });

  it('shows draft workloads without editing controls to a team reader', async () => {
    await render(
      matrix({
        rights: plannerRights({
          'planner.plans': ['read'],
          'planner.drafts': ['read'],
          'planner.scheduling': ['read'],
        }),
      }),
    );
    await expect.element(page.getByText('Drafts', { exact: true })).toBeVisible();
    await expect.element(page.getByRole('checkbox')).not.toBeInTheDocument();
    await expect.element(page.getByText('Volunteer workload', { exact: true })).toBeVisible();
    await expect
      .element(page.getByText(/Add song|Rotate volunteers|Plan multiple services/u))
      .not.toBeInTheDocument();
  });

  it('omits staffing and write actions from published links and labels empty slots for readers', async () => {
    const planLink = vi.fn<typeof link>(link);
    await render(matrix({ rights: plannerRights({ 'planner.plans': ['read'] }), planLink }));
    await expect.element(page.getByText('Published')).toBeVisible();
    await expect.element(page.getByText('Unfilled song slot', { exact: true })).toBeVisible();
    await expect.element(page.getByText('Add song')).not.toBeInTheDocument();
    await expect
      .element(
        page.getByText(
          /Teams|Eli|Ben|confirmed|workload|Rotate volunteers|Plan multiple services/iu,
        ),
      )
      .not.toBeInTheDocument();
    expect(
      planLink.mock.calls.every(
        ([view]) => view.published && !view.positionId && view.panel !== 'teams',
      ),
    ).toBeTruthy();
    await page.getByRole('button', { name: 'Rows', exact: true }).click();
    await expect
      .element(page.getByRole('menuitemcheckbox', { name: 'Positions' }))
      .not.toBeInTheDocument();
    await page.getByRole('menuitemcheckbox', { name: 'Theme' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByRole('link', { name: 'Water', exact: true })).toBeVisible();
  });

  it('bounds long comparisons and keeps the remaining columns reachable', async () => {
    await page.viewport(1440, 960);
    const plans = Array.from({ length: 13 }, (_, index) => ({
      ...plan,
      id: String(index),
      date: dateAtOffset(period.from, index),
      title: `Plan ${index}`,
    }));
    const onColumn = vi.fn<(id: string) => void>();
    const options = { overview: { ...overview, plans }, onColumn };
    const screen = await render(matrix({ ...options, columns: plans.slice(0, 12) }));
    await expect.element(page.getByText('Plan 12', { exact: true })).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Next page' }).click();
    expect(onColumn).toHaveBeenLastCalledWith('12');
    await screen.rerender(matrix({ ...options, columns: plans.slice(12), view: { column: '12' } }));
    await expect.element(page.getByText('Plan 12', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Previous page' }).click();
    expect(onColumn).toHaveBeenLastCalledWith('0');
    await page.viewport(320, 740);
    await page.getByRole('button', { name: 'Previous plan', exact: true }).click();
    expect(onColumn).toHaveBeenLastCalledWith('11');
  });

  it.each(['fr', 'ru', 'sv'] as const)(
    'keeps the full %s title, time links and collapsed sections accessible on a short screen',
    async (locale) => {
      await page.viewport(320, 360);
      const title = 'Lorem ipsum '.repeat(24).trim();
      const services = Array.from({ length: 48 }, (_, index) => ({
        ...summary(early),
        serviceId: String(index),
        time: `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`,
      }));
      await render(
        matrix({ locale, overview: { ...overview, plans: [{ ...plan, title, services }] } }),
      );
      await expect.element(page.getByText(title)).toBeVisible();
      const region = page.getByRole('region', { name: locales[locale].Planner.overview });
      region.element().style.maxHeight = '250px';
      await expect.element(page.getByRole('rowgroup').first()).toHaveAttribute('data-pin-dates');
      await expect
        .element(page.getByRole('link', { name: '23:30', exact: true }))
        .toHaveAttribute('href', '#water/47');
      const labels = locales[locale].Planner;
      await page.getByRole('button', { name: labels.plan_column, exact: true }).click();
      await expect.element(page.getByText('Anna')).not.toBeInTheDocument();
      await expect
        .element(page.getByRole('button', { name: labels.teams_tab }))
        .toHaveAttribute('aria-expanded', 'true');
    },
  );
});
