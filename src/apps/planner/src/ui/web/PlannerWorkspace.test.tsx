import type { Song } from '@sundae/app-songs/contracts';
import { loadMessages } from '@sundae/app-songs/locales';
import { fullPermissionSet } from '@sundae/libs/registry';
import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { plannerApp } from '../../AppDefinition';
import type {
  CandidateAction,
  CompletionActions,
  MusicActions,
  OverviewActions,
  OverviewView,
  Plan,
  PlannerActions,
  PlannerResult,
  PlannerSnapshot,
  PlannerView,
  ReschedulePosition,
  ScheduleAction,
  Team,
} from '../../contracts';
import plannerMessages from '../../locales/en.json';
import french from '../../locales/fr.json';
import { serviceSummary } from '../../MultiWeek';
import { newItem } from '../../Order';
import { plannerRights } from '../../permissions';
import { blankDraft, newPlan } from './DraftFixture';
import type { Library } from './MediaLibrary';
import { OverviewWorkspace } from './OverviewWorkspace';
import { PlannerWorkspace } from './PlannerWorkspace';

const admin = plannerRights(fullPermissionSet([plannerApp]));

const messages = { ...plannerMessages, ...(await loadMessages('en')) };
const button = (name: string) => page.getByRole('button', { name, exact: true });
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
    adjacent?: PlannerSnapshot['adjacent'];
    music?: PlannerActions['music'];
    musicSuspended?: boolean;
    musicians?: PlannerSnapshot['musicians'];
    library?: Library;
    attachments?: PlannerSnapshot['attachments'];
    extraNotes?: PlannerSnapshot['extraNotes'];
    noteOptions?: PlannerSnapshot['noteOptions'];
    songLink?: (arrangementId: string) => string;
    leaders?: PlannerSnapshot['leaders'];
    onRefresh?: () => void;
    locale?: 'en' | 'fr';
    requiresSongsToPublish?: boolean;
    serviceTypeVersion?: number;
    plan?: Plan;
    hasNext?: boolean;
    view?: PlannerView;
    onNavigate?: (view: PlannerView) => void;
    onOverview?: (view?: OverviewView) => void;
    change?: PlannerActions['change'];
    previewReschedule?: PlannerActions['previewReschedule'];
    completions?: PlannerSnapshot['completions'];
    completion?: CompletionActions;
    team?: Team;
    schedule?: ScheduleAction;
    candidates?: CandidateAction;
  } = {},
) {
  const workspaceKey = options.workspaceKey ?? 'north';
  const canEdit = options.canEdit ?? true;
  const handleOverview = options.onOverview;
  const view: PlannerView = options.view ?? { tab: 'upcoming', page: 0, plan: active.id };
  return (
    <IntlProvider
      locale={options.locale ?? 'en'}
      messages={options.locale === 'fr' ? french : messages}
      timeZone="UTC"
    >
      <PlannerWorkspace
        workspaceKey={workspaceKey}
        library={options.library}
        churchName={workspaceKey}
        rights={
          canEdit
            ? { ...admin, canPublish: options.canPublish ?? true }
            : plannerRights({ 'planner.plans': ['read'] })
        }
        view={view}
        snapshot={{
          active: options.plan ?? active,
          attachments: options.attachments,
          completions: options.completions,
          team: options.team,
          musicians: options.musicians,
          extraNotes: options.extraNotes,
          noteOptions: options.noteOptions,
          musicSuspended: options.musicSuspended,
          leaders: options.leaders,
          adjacent: options.adjacent,
          pendingChanges: view.published ? undefined : [{ kind: 'first' }],
          publication:
            view.published || options.publishedDraft
              ? {
                  author: 'Sam',
                  publishedAt: '2026-03-01T10:00:00Z',
                  serviceName: service.name,
                  changes: [{ kind: 'first' }],
                }
              : undefined,
          requiresSongsToPublish: options.requiresSongsToPublish,
          types: [
            { ...service, version: options.serviceTypeVersion ?? service.version },
            { ...service, id: 'evening', name: 'Evening' },
          ],
          timezone: 'UTC',
          plans: !view.plan && options.plan ? [{ ...options.plan, services: [service.time] }] : [],
          hasNext: options.hasNext ?? false,
        }}
        actions={{
          verify,
          draft: blankDraft(service),
          completion: options.completion,
          previewReschedule: options.previewReschedule,
          change: options.change ?? vi.fn<PlannerActions['change']>(),
          schedule: options.schedule,
          candidates: options.candidates,
          music: options.music,
        }}
        songLink={options.songLink}
        getMemberLink={() => ''}
        onNavigate={options.onNavigate ?? vi.fn<(view: PlannerView) => void>()}
        onOverview={handleOverview}
        onRefresh={options.onRefresh ?? vi.fn<() => void>()}
        onTemplates={vi.fn<() => void>()}
      />
    </IntlProvider>
  );
}

async function editSchedule(options: {
  change: PlannerActions['change'];
  previewReschedule: PlannerActions['previewReschedule'];
  publishedDraft?: boolean;
}) {
  const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
  const screen = await render(workspace(verify, { plan: sunday, ...options }));
  await button('More actions').click();
  await button('Edit plan').click();
  return screen;
}

describe(OverviewWorkspace, () => {
  it('retains the original weeks through a midnight refresh and a failed save', async () => {
    const creation = Promise.withResolvers<PlannerResult>();
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({ fingerprint: 'review', dates: [{ date: sunday.date }] })
      .mockReturnValueOnce(creation.promise)
      .mockResolvedValueOnce('ok');
    const actions = {
      draft: blankDraft(service),
      batch,
      sources: vi.fn<OverviewActions['sources']>(),
      choices: vi.fn<OverviewActions['choices']>(),
      copy: vi.fn<OverviewActions['copy']>(),
    };
    const period = vi.fn<() => void>();
    const overview = (from: string, to: string) => (
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <OverviewWorkspace
          rights={admin}
          churchName="North"
          overview={{
            period: { from, to },
            compare: false,
            types: [service],
            plans: [],
            columns: [],
          }}
          actions={actions}
          onColumn={vi.fn<() => void>()}
          onPeriod={period}
          planLink={() => ''}
        />
      </IntlProvider>
    );
    const screen = await render(overview(sunday.date, '2027-06-05'));
    await button('Plan multiple services').click();
    await button('Review dates').click();
    const theme = page.getByRole('textbox', { name: 'Theme' });
    await theme.fill('Exodus');
    await button('Create drafts').click();
    await screen.rerender(overview('2027-05-10', '2027-06-06'));
    await expect.element(theme).toBeDisabled();
    creation.resolve('failed');
    await expect.element(theme).toBeEnabled();
    await expect.element(theme).toHaveValue('Exodus');
    await button('Create drafts').click();
    expect(batch.mock.calls[2]).toStrictEqual(batch.mock.calls[1]);
    expect(period).toHaveBeenCalledWith(
      { from: sunday.date, to: sunday.date, serviceTypeId: service.id },
      false,
      {},
    );
  });

  it('links each published time to its own service', async () => {
    const times = [...active.times, late];
    const services = times.map((slot) => serviceSummary({ slot, items: [], music: false }));
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <OverviewWorkspace
          rights={plannerRights({ 'planner.plans': ['read'] })}
          churchName="North"
          overview={{
            period: { from: active.date, to: active.date },
            compare: false,
            types: [service],
            plans: [{ ...active, service: service.name, services }],
            columns: [{ ...active, service: service.name, services, music: [] }],
          }}
          onColumn={vi.fn<() => void>()}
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
  it('opens the publication review from Agenda only for publishers', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const view = { tab: 'upcoming', page: 0, plan: active.id, panel: 'review' } as const;
    const screen = await render(workspace(verify, { view }));
    await expect.element(page.getByRole('region', { name: 'Review changes' })).toBeVisible();
    await screen.rerender(workspace(verify, { view, workspaceKey: 'limited', canPublish: false }));
    await expect
      .element(page.getByRole('region', { name: 'Review changes' }))
      .not.toBeInTheDocument();
  });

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
    const view = { ...list, plan: sunday.id, focusPlanId: sunday.id };
    expect(onNavigate).toHaveBeenCalledWith(view);

    await screen.rerender(workspace(verify, { ...options, view }));
    await expect.element(row).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Back to services' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onNavigate).toHaveBeenLastCalledWith({
      ...list,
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
    const adjacent = {
      previous: { id: 'previous', title: sunday.title, date: '2027-05-02' },
      next: { id: 'next', title: sunday.title, date: '2027-05-16' },
    };
    await render(workspace(verify, { view, plan: sunday, adjacent, onNavigate }));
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
    await page.getByRole('button', { name: 'Back to week comparison' }).click();
    expect(onOverview).toHaveBeenCalledExactlyOnceWith(period);
  });

  it.each([
    { initial: 60, minutes: 141, tab: 'upcoming' },
    { initial: 180, minutes: 140, tab: 'past' },
  ])(
    'moves an overnight service to $tab across spring forward',
    async ({ initial, minutes, tab }) => {
      // At 03:15 in New York, only 140 minutes have elapsed since 23:55.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-08T07:15:00Z'));
      try {
        const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
        const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
        const onNavigate = vi.fn<(view: PlannerView) => void>();
        const plan = {
          ...active,
          date: '2026-03-07',
          timezone: 'America/New_York',
          times: [{ ...late, time: '23:55', minutes: initial }],
          starts: { late: Date.parse('2026-03-08T04:55:00Z') },
        };
        const view: PlannerView = {
          tab: tab === 'upcoming' ? 'past' : 'upcoming',
          page: 0,
          plan: plan.id,
        };
        await render(workspace(verify, { plan, view, change, onNavigate }));
        await button('More actions').click();
        await button('Edit plan').click();
        await page.getByLabelText('Length (min)').fill(String(minutes));
        await button('Save draft').click();
        expect(onNavigate.mock.calls[0]?.[0]).toMatchObject({ plan: plan.id, tab });
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it.each([
    { field: 'date', label: 'Service date', value: '2000-01-02' },
    { field: 'timezone', label: 'Service time zone', value: 'UTC' },
    { field: 'serviceTypeId', label: 'Service type', value: 'evening' },
  ])('returns to the filtered comparison after editing $field', async ({ field, label, value }) => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const onNavigate = vi.fn<(view: PlannerView) => void>();
    const onOverview = vi.fn<(view?: OverviewView) => void>();
    const period = {
      from: sunday.date,
      to: '2027-05-30',
      serviceTypeId: service.id,
      series: 'Rivers',
      season: 'Spring',
      compare: true,
    };
    const view: PlannerView = {
      tab: 'upcoming',
      page: 0,
      plan: sunday.id,
      returnTo: { type: 'overview', ...period },
    };
    const options = { change, onNavigate, onOverview };
    const screen = await render(workspace(verify, { ...options, plan: sunday, view }));
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Edit plan' }).click();
    const input = page.getByLabelText(label);
    await (field === 'date' ? input.fill(value) : input.selectOptions(value));
    await page.getByRole('button', { name: 'Save draft' }).click();
    expect(change.mock.calls[0]?.[0]).toMatchObject({ type: 'plan', plan: { [field]: value } });
    const next = onNavigate.mock.calls[0]?.[0];
    expect(next).toMatchObject({ plan: sunday.id, returnTo: view.returnTo });

    const plan = { ...sunday, [field]: value, version: sunday.version + 1 };
    await screen.rerender(workspace(verify, { ...options, plan, view: next }));
    await page.getByRole('button', { name: 'Back to week comparison' }).click();
    expect(onOverview).toHaveBeenCalledExactlyOnceWith(period);
  });

  describe('Rescheduling', () => {
    const seat: ReschedulePosition = {
      id: 'seat',
      name: 'Piano',
      status: 'accepted',
      volunteer: 'Sam',
      blocked: false,
      substitute: false,
      before: ['late'],
      after: ['late'],
      existing: { unavailable: false, overlap: false },
      proposed: { unavailable: false, overlap: false },
    };

    it('reviews only the later start and keeps edits through both back steps', async () => {
      const change = vi
        .fn<PlannerActions['change']>()
        .mockResolvedValueOnce('review_schedule')
        .mockResolvedValueOnce('review_schedule')
        .mockResolvedValueOnce('ok');
      const previewReschedule = vi
        .fn<NonNullable<PlannerActions['previewReschedule']>>()
        .mockImplementation(
          async (plan) =>
            await Promise.resolve({
              token: 'reviewed',
              before: sunday,
              after: plan,
              positions: [seat],
              unchanged: [
                {
                  ...seat,
                  id: 'sound',
                  name: 'Sound',
                  volunteer: 'Jo',
                  before: ['early'],
                  after: ['early'],
                },
              ],
            }),
        );
      await editSchedule({ change, previewReschedule, publishedDraft: true });
      const time = page.getByRole('dialog').getByLabelText('Service time', { exact: true }).first();
      await time.fill('11:30');
      await button('Save draft').click();
      const review = page.getByRole('dialog', { name: 'Review time change' });
      await expect
        .element(review.getByRole('heading', { name: 'Review time change' }))
        .toHaveFocus();
      await expect.element(review.getByText('11:00', { exact: true })).toBeVisible();
      await expect.element(review.getByText('11:30', { exact: true })).toBeVisible();
      await expect.element(review.getByText('09:00 start stays the same')).toBeVisible();
      await expect.element(review.getByText('09:00 only')).toBeVisible();
      await expect.element(review.getByText('Request a new reply · 1')).toBeVisible();
      await expect
        .element(review.getByText(messages.Planner.published_order_unchanged))
        .toBeVisible();
      const kept = review.getByText('Keep existing replies · 1');
      await expect.element(review.getByText('Jo', { exact: true })).not.toBeVisible();
      kept.element().closest('summary')?.focus();
      await userEvent.keyboard('{Enter}');
      await expect.element(review.getByText('Jo', { exact: true })).toBeVisible();
      await expect.element(review.getByText('Sound', { exact: true })).toBeVisible();
      await button('Review 1 request').click();
      await expect.element(page.getByText('1 inbox notification')).toBeVisible();
      await button('Back').click();
      await button('Back').click();
      await expect.element(time).toHaveValue('11:30');
      expect(change).toHaveBeenCalledOnce();
      await button('Save draft').click();
      expect(previewReschedule).toHaveBeenCalledTimes(2);
      await button('Review 1 request').click();
      expect(change).toHaveBeenCalledTimes(2);
      await button('Save and send 1 request').click();
      expect(change).toHaveBeenLastCalledWith({
        ...change.mock.calls[1]?.[0],
        review: { token: 'reviewed', reconfirm: true },
      });
    });

    it('separates pending requests, updates and private changes and preserves stale edits', async () => {
      const change = vi
        .fn<PlannerActions['change']>()
        .mockResolvedValueOnce('review_schedule')
        .mockResolvedValueOnce('conflict');
      await editSchedule({
        change,
        previewReschedule: vi
          .fn<NonNullable<PlannerActions['previewReschedule']>>()
          .mockResolvedValue({
            token: 'reviewed',
            before: sunday,
            after: { ...sunday, venue: 'Chapel' },
            positions: [
              {
                ...seat,
                substitute: true,
                proposed: { unavailable: true, overlap: true },
              },
              { ...seat, id: 'leader', name: 'Leader', status: 'pending' },
              { ...seat, id: 'guitar', name: 'Guitar', status: 'assigned' },
              { ...seat, id: 'drums', name: 'Drums', status: 'declined' },
            ],
            unchanged: [],
          }),
      });
      await page.getByLabelText('Venue').fill('Chapel');
      await button('Save draft').click();
      await expect.element(page.getByText('Chapel')).toBeVisible();
      await expect.element(page.getByText('Availability conflict')).toBeVisible();
      await expect.element(page.getByText('Overlapping assignment')).toBeVisible();
      await expect.element(page.getByText(messages.Planner.reschedule_substitute)).toBeVisible();
      await expect.element(page.getByText('No notification · 2')).toBeVisible();
      await expect.element(page.getByText('Stays private')).toBeVisible();
      await expect.element(page.getByText('Position reopens')).toBeVisible();
      await expect.element(button('Review 2 requests')).toBeVisible();
      const reconfirm = page.getByRole('checkbox', {
        name: /Ask affected confirmed/u,
      });
      await expect.element(reconfirm).toBeChecked();
      await reconfirm.click();
      await expect.element(page.getByText('Request a new reply · 1')).toBeVisible();
      await expect.element(page.getByText('Notify without asking for a reply · 1')).toBeVisible();
      await button('Review 2 notifications').click();
      await expect.element(page.getByText('2 inbox notifications')).toBeVisible();
      await expect.element(page.getByText(messages.Planner.notice_reconfirm)).toBeVisible();
      await expect.element(page.getByText(messages.Planner.notice_rescheduled)).toBeVisible();
      expect(change).toHaveBeenCalledOnce();
      await button('Save and send 2 notifications').click();
      expect(change).toHaveBeenLastCalledWith(
        expect.objectContaining({
          review: { token: 'reviewed', reconfirm: false },
        }),
      );
      await expect.element(page.getByLabelText('Venue')).toHaveValue('Chapel');
      await expect.element(page.getByText(messages.Planner.conflict)).toBeVisible();
      await expect.element(button('Save and send 2 notifications')).not.toBeInTheDocument();
    });

    it('drops the private review when a refresh removes scheduling access', async () => {
      const change = vi.fn<PlannerActions['change']>().mockResolvedValue('review_schedule');
      const screen = await editSchedule({
        change,
        previewReschedule: vi
          .fn<NonNullable<PlannerActions['previewReschedule']>>()
          .mockResolvedValue({
            token: 'reviewed',
            before: sunday,
            after: { ...sunday, venue: 'Chapel' },
            positions: [{ ...seat, volunteer: 'Private volunteer' }],
            unchanged: [],
          }),
      });
      await page.getByLabelText('Venue').fill('Chapel');
      await button('Save draft').click();
      await button('Review 1 request').click();
      await expect.element(page.getByText('Private volunteer')).toBeVisible();
      const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
      await screen.rerender(workspace(verify, { plan: sunday, change }));
      await expect.element(page.getByText('Private volunteer')).not.toBeInTheDocument();
      await expect.element(page.getByText(messages.Planner.reschedule_access)).toBeVisible();
      await expect.element(page.getByLabelText('Venue')).toHaveValue('Chapel');
      expect(change).toHaveBeenCalledOnce();
    });

    it('saves private assignments without offering to send requests', async () => {
      const change = vi
        .fn<PlannerActions['change']>()
        .mockResolvedValueOnce('review_schedule')
        .mockResolvedValueOnce('ok');
      await editSchedule({
        change,
        previewReschedule: vi
          .fn<NonNullable<PlannerActions['previewReschedule']>>()
          .mockResolvedValue({
            token: 'private',
            before: sunday,
            after: { ...sunday, venue: 'Chapel' },
            positions: [{ ...seat, status: 'assigned' }],
            unchanged: [],
          }),
      });
      await page.getByLabelText('Venue').fill('Chapel');
      await button('Save draft').click();
      await expect.element(page.getByText(messages.Planner.order_stays_draft)).toBeVisible();
      await expect.element(page.getByText('No notification · 1')).toBeVisible();
      await button('Save without notifying').click();
      expect(change).toHaveBeenLastCalledWith(
        expect.objectContaining({ review: expect.objectContaining({ token: 'private' }) }),
      );
    });

    it('shows both dates, zones and rehearsal duties and blocks an expired assignment', async () => {
      const change = vi.fn<PlannerActions['change']>().mockResolvedValue('review_schedule');
      const duties = ['practice', 'late'];
      await editSchedule({
        change,
        previewReschedule: vi
          .fn<NonNullable<PlannerActions['previewReschedule']>>()
          .mockImplementation(
            async (plan) =>
              await Promise.resolve({
                token: 'blocked',
                before: sunday,
                after: plan,
                positions: [
                  { ...seat, blocked: true, before: duties, after: duties },
                  { ...seat, id: 'past', blocked: true, changesPastService: true },
                ],
                unchanged: [],
              }),
          ),
      });
      await page.getByLabelText('Service date').fill('2027-05-16');
      await page.getByLabelText('Service time zone').selectOptions('UTC');
      await page.getByLabelText('Rehearsal', { exact: true }).fill('19:45');
      await button('Save draft').click();
      const review = page.getByRole('dialog', { name: 'Review time change' });
      await expect.element(review.getByText('Sunday, May 9, 2027')).toBeVisible();
      await expect.element(review.getByText('Sunday, May 16, 2027')).toBeVisible();
      await expect.element(review.getByText('America/New_York')).toBeVisible();
      await expect.element(review.getByText('UTC')).toBeVisible();
      await expect.element(review.getByText(/Rehearsal · 2027-05-08 · 19:00/u)).toBeVisible();
      await expect.element(review.getByText(/Rehearsal · 2027-05-15 · 19:45/u)).toBeVisible();
      await expect.element(review.getByText(messages.Planner.reschedule_blocked)).toBeVisible();
      await expect
        .element(review.getByText(messages.Planner.reschedule_past_service))
        .toBeVisible();
      await expect.element(button('Save without notifying')).toBeDisabled();
      expect(change).toHaveBeenCalledOnce();
    });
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
    const song = row(/Living hope/u);
    await expect.element(song).toHaveTextContent(/09:08.*11:08.*5:00.*Living hope.*Maya.*D/u);
    await expect.element(song.getByRole('cell', { name: 'D', exact: true })).toBeVisible();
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

    const times = plan.times.map((slot) =>
      slot.id === late.id ? { ...slot, dayOffset: 1 } : slot,
    );
    const starts = { ...plan.starts, late: Date.parse('2027-05-10T15:00:00Z') };
    await screen.rerender(workspace(verify, { plan: { ...plan, times, starts } }));
    const nextDay = table.getByRole('button', { name: /2027-05-10 · 11:00 –/u });
    await expect.element(nextDay).toHaveTextContent('May 10, 11:00');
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
    await expect.element(page.getByRole('button', { name: 'Add item' })).not.toBeInTheDocument();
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

  it('prints only shared and selected team notes on plans and order items', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const category = { category: 'Production', categoryId: 'production' };
    const itemId = sunday.order.items[2]?.id;
    const extraNotes: PlannerSnapshot['extraNotes'] = [
      { ...category, id: '1', audience: 'everyone', text: 'Foyer opens early' },
      {
        ...category,
        id: '2',
        audience: 'team',
        teamId: 'band',
        team: 'Band',
        text: 'Check monitors',
        itemId,
      },
      {
        ...category,
        id: '3',
        audience: 'team',
        teamId: 'hosts',
        team: 'Hosts',
        text: 'Open the side entrance',
      },
      { ...category, id: '4', audience: 'private', text: 'Coordinator reminder' },
    ];
    await render(workspace(verify, { plan: sunday, extraNotes }));
    const choice = page.getByRole('combobox', { name: 'Print for' });
    const printed = () =>
      extraNotes
        .filter((note) => !page.getByText(note.text).element().closest('[class~="print:hidden"]'))
        .map((note) => note.id);
    expect(printed()).toStrictEqual(['1']);
    await choice.selectOptions('band');
    expect(printed()).toStrictEqual(['1', '2']);
    await choice.selectOptions('hosts');
    expect(printed()).toStrictEqual(['1', '3']);
    await choice.selectOptions('mine');
    expect(printed()).toStrictEqual(['1', '2', '3']);
  });

  it('keeps an unsaved target length when another editor deletes a private note', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('conflict');
    const category = { category: 'Production', categoryId: 'production' };
    const extraNotes: PlannerSnapshot['extraNotes'] = [
      { ...category, id: 'removed', audience: 'private', text: 'Private reminder' },
      { ...category, id: 'kept', audience: 'private', text: 'Another reminder' },
    ];
    const screen = await render(workspace(verify, { extraNotes, change }));
    await button('Edit target length').click();
    const target = page.getByRole('spinbutton', { name: /Target length/u });
    await target.fill('60');
    await expect.element(page.getByText('Private reminder')).toBeVisible();
    verify.mockResolvedValue({ ...verified, changed: true, hiddenNoteIds: ['removed'] });
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText('Private reminder')).not.toBeInTheDocument();
    await expect.element(page.getByText('Another reminder')).toBeVisible();
    await expect.element(page.getByText(messages.Planner.version_changed)).toBeVisible();
    await expect.element(target).toHaveValue(60);
    await button('Save changes').click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: active.id,
      version: active.version,
      order: { ...active.order, targetMinutes: 60 },
    });
    await button('Review latest draft').click();
    const plan = { ...active, version: active.version + 1 };
    await screen.rerender(workspace(verify, { plan, change, extraNotes: extraNotes.slice(1) }));
    await expect.element(target).toHaveValue(60);
    await button('Reapply changes').click();
    await expect.element(target).toHaveValue(60);
    await expect.element(button('Save changes')).toBeEnabled();
  });

  it('closes an open team note editor when its note is withdrawn', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const category = {
      id: 'production',
      name: 'Production',
      scope: 'both',
      archived: false,
    } as const;
    const note = {
      id: 'sound',
      category: category.name,
      categoryId: category.id,
      audience: 'team',
      teamId: 'band',
      team: 'Band',
      text: 'Check monitors',
    } as const;
    await render(
      workspace(verify, {
        extraNotes: [note],
        noteOptions: { version: 1, categories: [category], teams: [{ id: 'band', name: 'Band' }] },
      }),
    );
    await button('Edit note').click();
    const input = page.getByRole('textbox', { name: 'Note text' });
    await expect.element(input).toHaveValue(note.text);
    verify.mockResolvedValue({ ...verified, changed: true, hiddenNoteIds: [note.id] });
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(page.getByText(note.text)).not.toBeInTheDocument();
    await expect.element(page.getByRole('combobox', { name: 'Print for' })).not.toBeInTheDocument();
    await expect.element(button('Edit target length')).toBeEnabled();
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
    const trigger = page.getByRole('button', { name: action });
    trigger.element().focus();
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
    await page.getByRole('button', { name: 'Back to services' }).click();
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
    const first = page.getByRole('button', { name: /10:00 –/u });
    await expect.element(second).toHaveAttribute('aria-pressed', 'false');
    await expect.element(first).toHaveAttribute('aria-pressed', 'true');
    expect(first.element().querySelector('svg[aria-hidden="true"]')).toBeVisible();
    second.element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(second).toHaveFocus();
    await expect.element(second).toHaveAttribute('aria-pressed', 'true');
    expect(second.element().querySelector('svg[aria-hidden="true"]')).toBeVisible();
    expect(first.element().querySelector('svg')).toBeNull();
  });

  const endedStatuses = ['assigned', 'declined', 'pending'] as const;

  it.each(endedStatuses)('clears and removes an ended %s position', async (status) => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const schedule = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const early = { id: 'early', kind: 'service', dayOffset: 0, time: '08:00', label: '' } as const;
    const plan = { ...active, times: [early, ...active.times] };
    const team: Team = {
      endedServiceIds: [early.id],
      positions: [
        {
          id: 'piano',
          name: 'Piano',
          serviceId: early.id,
          status,
          locksSchedule: status === 'pending',
          overlap: false,
          unavailable: false,
        },
      ],
    };
    const screen = await render(workspace(verify, { plan, team, schedule }));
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
    const remove = page.getByRole('button', { name: 'Remove Piano' });
    await expect.element(volunteer).not.toBeInTheDocument();
    await expect.element(remove).not.toBeInTheDocument();
    const send = page.getByRole('button', { name: 'Send request' });
    await expect.element(send).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Clear assignment' }).click();
    expect(schedule).toHaveBeenCalledExactlyOnceWith({
      type: 'assign',
      id: plan.id,
      version: plan.version,
      positionId: 'piano',
      userId: null,
    });

    const version = plan.version + 1;
    await screen.rerender(
      workspace(verify, {
        plan: { ...plan, version },
        team: {
          ...team,
          positions: team.positions.map((row) => ({
            ...row,
            status: 'open',
            locksSchedule: false,
          })),
        },
        schedule,
      }),
    );
    await expect.element(volunteer).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Change team' })).not.toBeInTheDocument();
    await remove.click();
    expect(schedule).toHaveBeenLastCalledWith({
      type: 'remove',
      id: plan.id,
      version,
      positionId: 'piano',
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
      positions: [
        {
          id: 'piano',
          name: 'Piano',
          serviceId: null,
          volunteer,
          status: 'pending',
          locksSchedule: true,
          overlap: false,
          unavailable: false,
          canRetry: true,
        },
      ],
    };
    const candidates = vi.fn<CandidateAction>().mockResolvedValue([]);
    const view = await render(workspace(verify, { team, schedule, candidates }));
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
        team: { ...team, withdrawOnly: true },
        schedule,
      }),
    );
    await expect.element(select).not.toBeInTheDocument();
    await expect.element(page.getByText(messages.Planner.loading_people)).not.toBeInTheDocument();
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
    await page.getByRole('button', { name: 'Edit target length' }).click();
    const second = page.getByRole('button', { name: /11:30 –/u });
    await expect.element(second).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Save changes' }).click();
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
    await page.getByRole('button', { name: 'Edit target length' }).click();
    await page.getByRole('spinbutton', { name: /Target length/u }).fill('45');
    const save = page.getByRole('button', { name: 'Save changes' });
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

  it.each([
    { event: 'draft', version: 4, serviceTypeVersion: 1, leader: 'Jo' },
    { event: 'service type', version: 3, serviceTypeVersion: 2, leader: 'Jo' },
    { event: 'linked leader', version: 3, serviceTypeVersion: 1, leader: 'Sam' },
  ])('requires another preview when the $event changes', async (update) => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const item = { ...newItem(), title: 'Welcome', positionId: 'host', leader: 'Jo' };
    const order = { ...sunday.order, items: [item] };
    const plan = { ...sunday, order };
    const screen = await render(workspace(verify, { plan, change }));
    const preview = page.getByRole('button', { name: 'Member preview' });
    const publish = page.getByRole('button', { name: 'Publish plan' });
    await preview.click();
    const view = { tab: 'upcoming', page: 0, plan: plan.id, serviceId: late.id } as const;
    await screen.rerender(workspace(verify, { plan: { ...plan }, change, view }));
    await publish.click();
    await expect.element(page.getByRole('dialog')).toBeVisible();

    const refreshed = {
      ...plan,
      version: update.version,
      order: { ...order, items: [{ ...item, leader: update.leader }] },
    };
    const { serviceTypeVersion } = update;
    await screen.rerender(workspace(verify, { plan: refreshed, change, view, serviceTypeVersion }));
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(publish).not.toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();

    await preview.click();
    await publish.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish plan' }).click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'publish',
      id: plan.id,
      version: refreshed.version,
      serviceTypeVersion,
      reviewedLeaders: [update.leader],
    });
  });

  it('closes the order editor when the refreshed plan arrives before save confirmation', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const confirmation = Promise.withResolvers<'ok'>();
    const change = vi.fn<PlannerActions['change']>().mockReturnValue(confirmation.promise);
    const screen = await render(workspace(verify, { change }));
    await page.getByRole('button', { name: 'Edit target length' }).click();
    const save = page.getByRole('button', { name: 'Save changes' });
    await save.click();

    const plan = { ...active, version: active.version + 1 };
    await screen.rerender(workspace(verify, { change, plan }));
    await expect.element(save).toBeDisabled();
    confirmation.resolve('ok');
    await expect.element(save).not.toBeInTheDocument();
  });

  it('keeps unsaved changes and the original version on a failed order retry', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi
      .fn<PlannerActions['change']>()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValue('conflict');
    const screen = await render(workspace(verify, { change }));
    await page.getByRole('button', { name: 'Edit target length' }).click();
    const target = page.getByRole('spinbutton', { name: /Target length/u });
    await target.fill('45');
    const save = page.getByRole('button', { name: 'Save changes' });
    await save.click();
    await expect.element(page.getByText(messages.Planner.failed)).toBeVisible();

    await save.click();
    await expect.element(page.getByText(messages.Planner.draft_conflict)).toBeVisible();
    await expect.element(target).toHaveValue(45);
    await expect.element(save).toBeDisabled();
    const plan = { ...active, version: active.version + 1 };
    await screen.rerender(workspace(verify, { change, plan }));
    await expect.element(target).toHaveValue(45);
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
    await page.viewport(1440, 960);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const screen = await render(workspace(verify, { plan, change }));
    const editor = page.getByRole('table', { name: 'Order of service' });
    const itemButton = (name: string) => editor.getByRole('button', { name, exact: true });
    const first = 'All service times · Key G · Sam · Occurrence 1 of 3';
    const second = 'Only 11:30 · Key D · Occurrence 2 of 3';
    const third = 'Only 11:30 · Key D · Occurrence 3 of 3';
    await expect.element(itemButton(`Edit item Light · ${first}`)).toBeVisible();
    await itemButton(`Options for Light · ${first}`).click();
    const move = page.getByRole('menuitem', { name: `Move Light down · ${first}` });
    await expect.element(move).toBeVisible();
    expect(move.element().closest('[data-private]')).not.toBeNull();
    await userEvent.keyboard('{Escape}');

    await expect.element(itemButton(`Options for Light · ${third}`)).toBeVisible();
    await expect
      .element(itemButton('Edit item Unfilled song slot · All service times · Occurrence 2 of 2'))
      .toBeVisible();
    await itemButton(`Options for Light · ${second}`).click();
    await page.getByRole('menuitem', { name: `Move Light up · ${second}` }).click();
    const order = { ...plan.order, items: [items[0], items[2], items[1], items[3], items[4]] };
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: plan.version,
      order,
    });
    const saved = change.mock.calls[0]?.[0];
    if (saved?.type !== 'order') {
      throw new Error('Expected order change');
    }
    await screen.rerender(
      workspace(verify, { change, plan: { ...plan, version: 4, order: saved.order } }),
    );
    await expect
      .element(itemButton('Edit item Light · Only 11:30 · Key D · Occurrence 1 of 3'))
      .toHaveFocus();
  });

  it('restores hidden edits in the panel after access is verified', async () => {
    const retry = Promise.withResolvers<typeof verified>();
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    await render(workspace(verify));
    await page.viewport(1440, 960);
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
    await expect.element(item).not.toBeVisible();
    window.dispatchEvent(new Event('pageshow'));
    expect(verify).toHaveBeenCalledTimes(2);
    await expect.element(item).not.toBeVisible();

    retry.resolve({ music: false, changed: true });
    await expect.element(title).toHaveValue('Unsaved welcome');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Discard changes' }).click();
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

function library(current: Song): MusicActions {
  const next = { ...current, revision: 2, revisionId: 'second' };
  return {
    lookup: async (query) => {
      await Promise.resolve();
      if (query.type === 'versions') {
        return { type: 'versions', versions: [current, next] };
      }
      if (query.type === 'revision') {
        return {
          type: 'revision',
          song: query.revisionId === current.revisionId ? current : next,
        };
      }
      return null;
    },
    rehearse: vi.fn<MusicActions['rehearse']>(),
    preferences: vi.fn<MusicActions['preferences']>(),
    collections: vi.fn<MusicActions['collections']>(),
  };
}

const songLink = (id: string) => `/songs/${id}`;

async function editNotes() {
  const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
  const view = await render(workspace(verify));
  await button('More actions').click();
  await button('Edit plan').click();
  const notes = page.getByRole('textbox', { name: 'Notes' });
  await notes.fill('Private notes');
  return { view, verify, notes, input: notes.element() };
}

async function editReport(save: CompletionActions['save']) {
  const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
  const song = { id: 'song', title: 'Light', key: 'D', leader: '', added: false, skipped: false };
  const load = vi.fn<CompletionActions['load']>().mockResolvedValue({
    serviceId: late.id,
    token: 'original',
    songs: [song],
  });
  await render(
    workspace(verify, {
      plan: sunday,
      view: { tab: 'past', page: 0, plan: sunday.id, published: true },
      completions: [{ serviceId: late.id, completed: true }],
      completion: { load, save },
    }),
  );
  expect(load).not.toHaveBeenCalled();
  await button('Correct completed service · 11:00').click();
  expect(load).toHaveBeenCalledExactlyOnceWith(late.id);
  return page.getByRole('dialog');
}

describe('Dialog navigation', () => {
  it('discards late reports when a service is closed and reopened without access', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const pending = Promise.withResolvers<Awaited<ReturnType<CompletionActions['load']>>>();
    const load = vi
      .fn<CompletionActions['load']>()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue(null);
    const save = vi.fn<CompletionActions['save']>();
    await render(
      workspace(verify, {
        plan: sunday,
        view: { tab: 'past', page: 0, plan: sunday.id, published: true },
        completions: [{ serviceId: late.id, completed: false }],
        completion: { load, save },
      }),
    );
    const trigger = button('Mark service completed · 11:00');
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect.element(dialog.getByText(messages.Planner.loading)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await trigger.click();
    await expect.element(dialog.getByText(messages.Planner.unavailable)).toBeVisible();
    await act(async () => {
      pending.resolve({ serviceId: late.id, token: null, songs: [] });
      await pending.promise;
    });
    await expect.element(dialog.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(button('Confirm performances')).not.toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('protects a correction on Back, reload and Escape through a delayed save failure', async () => {
    const original = window.location.href;
    window.history.pushState(null, '', '#report');
    const pending = Promise.withResolvers<PlannerResult>();
    const save = vi
      .fn<CompletionActions['save']>()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce('ok');
    const dialog = await editReport(save);
    const key = dialog.getByRole('textbox', { name: 'Key' });
    await key.fill('E');
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeFalsy();
    window.history.back();
    await button('Keep editing').click();
    expect(window.location.hash).toBe('#report');
    await expect.element(key).toHaveValue('E');

    await button('Confirm performances').click();
    await expect.element(key).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).toBeVisible();
    await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
    await expect.element(button('Close')).toBeDisabled();
    pending.reject(new Error('Offline'));
    await expect.element(dialog.getByText(messages.Planner.failed)).toBeVisible();
    await expect.element(key).toHaveValue('E');
    await userEvent.keyboard('{Escape}');
    await button('Keep editing').click();
    await button('Confirm performances').click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]).toStrictEqual(save.mock.calls[0]);
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
    window.history.back();
    await expect.poll(() => window.location.href).toBe(original);
  });

  it('blocks dismissal of an untouched report during submission and guards undo', async () => {
    const pending = Promise.withResolvers<PlannerResult>();
    const save = vi.fn<CompletionActions['save']>().mockReturnValueOnce(pending.promise);
    const dialog = await editReport(save);
    await button('Confirm performances').click();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).toBeVisible();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeFalsy();
    pending.resolve('conflict');
    await expect.element(dialog.getByText(messages.Planner.conflict)).toBeVisible();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
    await button('Undo completion').click();
    await button('Close').click();
    await button('Discard changes').click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledOnce();
  });

  it('keeps edited plan notes on Escape until dismissal is confirmed', async () => {
    const { notes } = await editNotes();
    await userEvent.keyboard('{Escape}');
    await expect.element(button('Keep editing')).toHaveFocus();
    await button('Keep editing').click();
    await expect.element(notes).toHaveValue('Private notes');
    await button('Close').click();
    await button('Discard changes').click();
    await expect.element(notes).not.toBeInTheDocument();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
  });

  it('guards hidden plan notes on reload and Back through reconnection', async () => {
    const original = window.location.href;
    window.history.pushState(null, '', '#offline-plan');
    const { verify, notes, input } = await editNotes();
    verify.mockRejectedValueOnce(new Error('Offline'));
    window.dispatchEvent(new Event('focus'));
    const warning = page.getByText(messages.Planner.disconnected);
    await expect.element(warning).toBeVisible();
    await expect.element(input).not.toBeVisible();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeFalsy();

    window.history.back();
    await expect.element(button('Keep editing')).toHaveFocus();
    await expect.element(input).not.toBeVisible();
    expect(window.location.hash).toBe('#offline-plan');
    window.dispatchEvent(new Event('online'));
    await expect.element(warning).not.toBeInTheDocument();
    await expect.element(button('Keep editing')).toHaveFocus();
    await button('Keep editing').click();
    await expect.element(notes).toHaveValue('Private notes');
    await notes.fill('More notes');
    window.history.back();
    await button('Discard changes').click();
    await expect.poll(() => window.location.href).toBe(original);
    await expect.element(notes).not.toBeInTheDocument();
  });

  it('resumes dashboard navigation once after discarding a hidden new plan', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const proceed = vi.fn<() => void>();
    const navigate = () =>
      document.dispatchEvent(
        new CustomEvent('sundae:before-navigate', { cancelable: true, detail: { proceed } }),
      );
    await render(workspace(verify, { view: { tab: 'upcoming', page: 0 } }));
    await button('New plan').click();
    await page.getByText('More details and schedule').click();
    const notes = page.getByRole('textbox', { name: 'Notes' });
    await notes.fill('Private draft');
    const input = notes.element();
    verify.mockRejectedValueOnce(new Error('Offline'));
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText(messages.Planner.disconnected)).toBeVisible();
    expect(navigate()).toBeFalsy();
    await button('Keep editing').click();
    await expect.element(input).not.toBeVisible();
    expect(proceed).not.toHaveBeenCalled();
    expect(navigate()).toBeFalsy();
    await button('Discard changes').click();
    await expect.poll(() => proceed.mock.calls.length).toBe(1);
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
    await button('Refresh').click();
    await expect.element(button('New plan')).toBeVisible();
    await expect.element(notes).not.toBeInTheDocument();
    await button('New plan').click();
    await page.getByText('More details and schedule').click();
    await expect.element(notes).toHaveValue('');
  });

  it('clears a hidden draft and its pending navigation when access is revoked', async () => {
    const { verify, input } = await editNotes();
    verify.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(null);
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText(messages.Planner.disconnected)).toBeVisible();
    const proceed = vi.fn<() => void>();
    document.dispatchEvent(
      new CustomEvent('sundae:before-navigate', { cancelable: true, detail: { proceed } }),
    );
    await expect.element(button('Keep editing')).toHaveFocus();
    window.dispatchEvent(new Event('online'));
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(input).not.toBeInTheDocument();
    await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
    expect(proceed).not.toHaveBeenCalled();
  });

  it('releases the guard when a refreshed plan removes the edit dialog', async () => {
    const { view, verify, notes } = await editNotes();
    await view.rerender(workspace(verify, { plan: { ...active, archived: true } }));
    await expect.element(notes).not.toBeInTheDocument();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
  });
});

describe('Order editing', () => {
  const song = { ...newItem(), kind: 'song' as const, title: 'Light', key: 'D', duration: 300 };
  const reprise = { ...song, id: crypto.randomUUID(), serviceIds: ['late'] };
  const plan = { ...sunday, order: { items: [song, reprise], targetMinutes: null } };
  const view = { tab: 'upcoming' as const, page: 0, plan: plan.id, panel: 'order' as const };
  const first = page.getByRole('button', { name: /Edit item Light .*Occurrence 1/u });
  const second = page.getByRole('button', { name: /Edit item Light .*Occurrence 2/u });
  const key = page.getByRole('textbox', { name: 'Key' });
  const save = button('Save changes');

  it('returns focus to the row after browsing or detaching its last file', async () => {
    await page.viewport(320, 720);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const media: Library = {
      churchId: 'north',
      userId: 'sam',
      search: vi.fn<Library['search']>().mockResolvedValue({ results: [], more: false }),
      change: vi.fn<Library['change']>().mockResolvedValue('ok'),
      upload: vi.fn<Library['upload']>(),
    };
    const file = {
      id: 'chart',
      itemId: song.id,
      filename: 'light.pdf',
      url: '/chart',
      contentType: 'application/pdf',
      revision: 1,
      size: 1024,
    };
    const screen = await render(workspace(verify, { plan, library: media, attachments: [file] }));
    await expect.element(button('Attach to item')).not.toBeInTheDocument();
    const menu = page.getByRole('button', { name: /Options for Light .*Occurrence 2/u });
    menu.element().focus();
    await userEvent.keyboard('{Enter}');
    page.getByRole('menuitem', { name: 'Attach to item' }).element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByText('No files found.')).toBeVisible();
    await expect.element(page.getByRole('heading', { name: 'Attach to item' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect.element(menu).toHaveFocus();
    await page.getByRole('button', { name: /Attachments · Light .*Occurrence 1/u }).click();
    await button('Detach').click();
    expect(media.change).toHaveBeenCalledWith({
      type: 'detach',
      fileId: file.id,
      target: { type: 'plan', id: plan.id, version: plan.version, itemId: song.id },
    });
    await screen.rerender(workspace(verify, { plan: { ...plan, version: 4 }, library: media }));
    await expect.element(first).toHaveFocus();
  });

  it('saves one appearance once and waits for a new version before restoring the row', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const screen = await render(workspace(verify, { plan, change, publishedDraft: true }));
    const rail = button('Plan information');
    await expect.element(rail).toHaveAttribute('aria-expanded', 'true');
    await first.click();
    await expect.element(rail).toHaveAttribute('aria-expanded', 'false');
    await expect.element(first).toHaveAttribute('aria-expanded', 'true');
    await expect.element(page.getByRole('heading', { name: 'Edit song' })).toHaveFocus();
    await key.fill('E');
    const dialog = page.getByRole('dialog', { name: 'Edit song' });
    await page.viewport(1200, 380);
    await expect.element(dialog).toBeVisible();
    await expect.element(key).toHaveFocus();
    await expect.element(key).toHaveValue('E');
    await page.viewport(1440, 960);
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(key).toHaveFocus();
    await page.getByRole('textbox', { name: /Duration/u }).fill('6:30');
    await expect
      .element(page.getByRole('row', { name: /End of service/u }).first())
      .toHaveTextContent(/09:06:30.*11:11:30/u);
    expect(plan.order.items[0]?.key).toBe('D');
    expect(change).not.toHaveBeenCalled();
    await save.click();
    const order = { ...plan.order, items: [{ ...song, key: 'E', duration: 390 }, reprise] };
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: 3,
      order,
    });
    await expect.element(save).toBeDisabled();
    await expect.element(button('Add item')).toBeDisabled();
    await button('Member preview').click();
    await expect
      .element(page.getByRole('region', { name: 'Review changes' }))
      .not.toBeInTheDocument();
    await screen.rerender(workspace(verify, { plan: { ...plan, version: 4, order }, change }));
    await expect.element(first).toHaveFocus();
    await expect.element(rail).toHaveAttribute('aria-expanded', 'true');
    await expect.element(page.getByText('Changes saved to draft')).toBeVisible();
    expect(change).toHaveBeenCalledOnce();
  });

  it('keeps unsaved input through failed and conflicting saves and merges only reviewed edits', async () => {
    await page.viewport(1100, 760);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi
      .fn<PlannerActions['change']>()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce('conflict')
      .mockResolvedValue('ok');
    const onRefresh = vi.fn<() => void>();
    const screen = await render(workspace(verify, { plan, change, onRefresh }));
    await first.click();
    await key.fill('E');
    await save.click();
    await expect.element(page.getByText(messages.Planner.failed)).toBeVisible();
    await expect.element(key).toHaveValue('E');
    await save.click();
    await button('Review latest draft').click();
    expect(onRefresh).toHaveBeenCalledOnce();
    const newest = { ...song, key: 'F', leader: 'Jo', cue: 'Wait' };
    const order = { items: [reprise, newest], targetMinutes: 45 };
    await screen.rerender(workspace(verify, { plan: { ...plan, version: 5, order }, change }));
    await expect.element(key).toHaveValue('E');
    await expect.element(save).toBeDisabled();
    await expect.element(page.getByText(/F · Jo/u)).toBeVisible();
    await button('Reapply changes').click();
    await expect.element(page.getByRole('textbox', { name: 'Entrance cue' })).toHaveValue('Wait');
    await expect.element(key).toHaveValue('E');
    expect(change).toHaveBeenCalledTimes(2);
    await save.click();
    expect(change).toHaveBeenLastCalledWith({
      type: 'order',
      id: plan.id,
      version: 5,
      order: { ...order, items: [reprise, { ...newest, key: 'E' }] },
    });
  });

  it('keeps an edit through a remote archive and reapplies it to the restored plan', async () => {
    await page.viewport(390, 844);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi
      .fn<PlannerActions['change']>()
      .mockResolvedValueOnce('conflict')
      .mockResolvedValue('ok');
    const onRefresh = vi.fn<() => void>();
    const options = { change, onRefresh, publishedDraft: true, canPublish: false };
    const screen = await render(workspace(verify, { ...options, plan }));
    await first.click();
    await key.fill('E');
    await save.click();
    await button('Review latest draft').click();
    expect(onRefresh).toHaveBeenCalledOnce();

    const archived = { ...plan, version: 4, archived: true };
    await screen.rerender(workspace(verify, { ...options, plan: archived }));
    await expect.element(key).toHaveValue('E');
    await expect.element(key).toBeDisabled();
    await expect.element(save).toBeDisabled();
    await expect.element(button('Reapply changes')).not.toBeInTheDocument();
    await expect.element(button('Restore plan')).not.toBeInTheDocument();
    await button('Cancel').click();
    await button('Keep editing').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Refresh' }).click();
    expect(onRefresh).toHaveBeenCalledTimes(2);

    const latest = { ...song, cue: 'Wait' };
    const order = { ...plan.order, items: [latest, reprise] };
    await screen.rerender(workspace(verify, { ...options, plan: { ...plan, version: 5, order } }));
    await expect.element(save).toBeDisabled();
    await button('Reapply changes').click();
    await expect.element(key).toHaveValue('E');
    expect(change).toHaveBeenCalledOnce();
    await save.click();
    expect(change).toHaveBeenLastCalledWith({
      type: 'order',
      id: plan.id,
      version: 5,
      order: { ...order, items: [{ ...latest, key: 'E' }, reprise] },
    });
  });

  it('discards an archived edit only after confirmation', async () => {
    await page.viewport(1100, 760);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const screen = await render(workspace(verify, { plan }));
    await button('Edit target length').click();
    const target = page.getByRole('spinbutton', { name: /Target length/u });
    await target.fill('45');
    const archived = { ...plan, version: 4, archived: true };
    await screen.rerender(workspace(verify, { plan: archived }));
    await expect.element(target).toBeDisabled();
    await expect.element(page.getByRole('article')).toHaveAttribute('data-unsaved', 'true');
    await button('Cancel').click();
    await button('Discard changes').click();
    await expect.element(target).not.toBeInTheDocument();
    await expect.element(page.getByRole('article')).toHaveAttribute('data-unsaved', 'false');
    await screen.rerender(workspace(verify, { plan: { ...plan, version: 5 } }));
    await expect.element(target).not.toBeInTheDocument();
  });

  it('clears retained edits when access to an archived draft is revoked', async () => {
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const screen = await render(workspace(verify, { plan }));
    await first.click();
    await key.fill('E');
    const archived = { ...plan, version: 4, archived: true };
    await screen.rerender(workspace(verify, { plan: archived }));
    await expect.element(key).toHaveValue('E');
    verify.mockResolvedValue(null);
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(key).not.toBeInTheDocument();
    await expect.element(page.getByText(plan.title)).not.toBeInTheDocument();
  });

  it.each([
    { type: 'position', link: { positionId: 'piano', leader: 'Piano' } },
    { type: 'member', link: { memberId: 'musician', leader: 'Max' } },
  ])('reapplies a typed leader over a conflicting $type link', async ({ link }) => {
    await page.viewport(1100, 760);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const screen = await render(workspace(verify, { plan, change }));
    await first.click();
    await page.getByRole('textbox', { name: 'Person or role' }).fill('Sam');
    const order = { ...plan.order, items: [{ ...song, ...link, cue: 'Wait' }, reprise] };
    await screen.rerender(workspace(verify, { plan: { ...plan, version: 4, order }, change }));
    await button('Review latest draft').click();
    await button('Reapply changes').click();
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: 4,
      order: { ...order, items: [{ ...song, leader: 'Sam', cue: 'Wait' }, reprise] },
    });
  });

  it('requires review after a remote deletion and never edits a replacement by index', async () => {
    await page.viewport(1100, 760);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const screen = await render(workspace(verify, { plan, change }));
    await first.click();
    await key.fill('E');
    const fresh = { ...plan, version: 4, order: { ...plan.order, items: [reprise] } };
    await screen.rerender(workspace(verify, { plan: fresh, change }));
    await expect.element(save).toBeDisabled();
    await button('Review latest draft').click();
    await button('Add as a new item').click();
    await expect.element(key).toHaveValue('E');
    expect(change).not.toHaveBeenCalled();
    await save.click();
    const saved = change.mock.calls[0]?.[0];
    expect(saved).toMatchObject({
      type: 'order',
      version: 4,
      order: { items: [reprise, { key: 'E' }] },
    });
    expect(saved?.type === 'order' && saved.order.items[1]?.id).not.toBe(song.id);
  });

  it('guards another row, tabs, preview, navigation and escape before discarding', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>();
    const onNavigate = vi.fn<(target: PlannerView) => void>();
    await render(workspace(verify, { plan, change, onNavigate }));
    await first.click();
    await key.fill('E');
    await expect.element(page.getByRole('article')).toHaveAttribute('data-unsaved', 'true');
    const unload = new Event('beforeunload', { cancelable: true });
    expect(window.dispatchEvent(unload)).toBeFalsy();
    await userEvent.keyboard('{Escape}');
    await expect.element(button('Keep editing')).toHaveFocus();
    await button('Keep editing').click();
    async function keep(action: typeof second) {
      await action.click();
      await button('Keep editing').click();
      await expect.element(key).toHaveValue('E');
    }
    await keep(second);
    await keep(page.getByRole('tab', { name: 'Music' }));
    await keep(button('Member preview'));
    await keep(button('Back to services'));
    await keep(button('More actions'));
    await second.click();
    await button('Discard changes').click();
    await expect.element(key).toHaveValue('D');
    await expect.element(second).toHaveAttribute('aria-expanded', 'true');
    await button('Cancel').click();
    await expect.element(second).toHaveFocus();
    expect(change).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('guards dashboard navigation and Back while an unsaved order is hidden', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const retry = Promise.withResolvers<typeof verified>();
    const proceed = vi.fn<() => void>();
    const original = window.location.href;
    window.history.pushState(null, '', '#offline-order');
    await render(workspace(verify));
    await button('Add item').click();
    const title = page.getByRole('textbox', { name: 'Title' });
    await title.fill('Unsaved welcome');
    const input = title.element();
    verify.mockRejectedValueOnce(new Error('Offline')).mockReturnValue(retry.promise);
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText(messages.Planner.disconnected)).toBeVisible();
    await expect.element(input).not.toBeVisible();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeFalsy();

    const navigate = new CustomEvent('sundae:before-navigate', {
      cancelable: true,
      detail: { proceed },
    });
    expect(document.dispatchEvent(navigate)).toBeFalsy();
    await expect.element(button('Keep editing')).toHaveFocus();
    await expect.element(input).not.toBeVisible();
    await button('Keep editing').click();
    expect(proceed).not.toHaveBeenCalled();
    window.history.back();
    await button('Keep editing').click();
    expect(window.location.hash).toBe('#offline-order');
    await button('Refresh').click();
    await expect.element(input).not.toBeVisible();
    retry.resolve(verified);
    await expect.element(title).toBeVisible();
    await expect.element(title).toHaveValue('Unsaved welcome');
    window.history.back();
    await button('Discard changes').click();
    await expect.poll(() => window.location.href).toBe(original);
  });

  it('resumes shell navigation once after explicit discard', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const proceed = vi.fn<() => void>();
    const navigate = () =>
      document.dispatchEvent(
        new CustomEvent('sundae:before-navigate', { cancelable: true, detail: { proceed } }),
      );
    await render(workspace(verify, { plan }));
    await first.click();
    await key.fill('E');
    expect(navigate()).toBeFalsy();
    await button('Keep editing').click();
    expect(proceed).not.toHaveBeenCalled();
    expect(navigate()).toBeFalsy();
    await button('Discard changes').click();
    await expect.poll(() => proceed.mock.calls.length).toBe(1);
    expect(navigate()).toBeTruthy();
    await expect.element(key).not.toBeInTheDocument();
  });

  it('keeps the active history entry until discard and resumes Back once', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const original = window.location.href;
    window.history.pushState(null, '', '#planner-order');
    await render(workspace(verify, { plan }));
    await first.click();
    await key.fill('E');
    window.history.back();
    await button('Keep editing').click();
    await expect.element(key).toHaveValue('E');
    expect(window.location.hash).toBe('#planner-order');
    window.history.back();
    await button('Discard changes').click();
    await expect.poll(() => window.location.href).toBe(original);
    await expect.element(key).not.toBeInTheDocument();
  });

  it('restores phone focus after validation, a dirty close and dismissal', async () => {
    await page.viewport(320, 720);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>();
    await render(workspace(verify, { plan: sunday, change, locale: 'fr' }));
    const add = button(french.Planner.add_item);
    await add.click();
    const dialog = page.getByRole('dialog', { name: french.Planner.add_item });
    const title = dialog.getByRole('textbox', { name: french.Planner.item_title });
    const submit = dialog.getByRole('button', { name: french.Planner.save_changes });
    await submit.click();
    await expect.element(title).toHaveFocus();
    await title.fill('Accueil');
    const duration = dialog.getByRole('textbox', { name: french.Planner.duration });
    await duration.fill('1:90');
    await submit.click();
    await expect.element(duration).toHaveFocus();
    await expect.element(duration).toHaveAttribute('aria-invalid', 'true');
    await userEvent.keyboard('{Escape}');
    await button(french.Planner.keep_editing).click();
    await expect.element(title).toHaveValue('Accueil');
    await button(french.Planner.close).click();
    await button(french.Planner.discard_changes).click();
    await expect.element(add).toHaveFocus();
    expect(change).not.toHaveBeenCalled();
  });

  it('fills a scoped slot, reports overlaps and preserves explicit selections', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const slot = {
      ...newItem(),
      kind: 'placeholder' as const,
      placement: 'response' as const,
      serviceIds: ['early'],
    };
    const closing = { ...reprise, placement: 'closing' as const };
    const order = { ...plan.order, items: [slot, closing] };
    await render(
      workspace(verify, {
        plan: { ...plan, order },
        view: { ...view, itemId: slot.id },
        change,
      }),
    );
    await page.getByRole('combobox', { name: 'Item type' }).selectOptions('song');
    await page.getByRole('textbox', { name: 'Title' }).fill('Morning');
    await page.getByRole('checkbox', { name: '11:00' }).click();
    await expect
      .element(page.getByRole('checkbox', { name: /including future/u }))
      .not.toBeChecked();
    await page.getByText('More options', { exact: true }).click();
    const placement = page.getByRole('combobox', { name: 'Placement in week comparison' });
    await expect.element(placement).toHaveValue('response');
    await placement.selectOptions('closing');
    await expect.element(page.getByText('Another item uses Closing at 11:00.')).toBeVisible();
    await save.click();
    await expect.element(placement).toHaveFocus();
    expect(change).not.toHaveBeenCalled();
    await placement.selectOptions('response');
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      version: 3,
      id: plan.id,
      order: {
        ...order,
        items: [
          { ...slot, kind: 'song', title: 'Morning', serviceIds: ['early', 'late'] },
          closing,
        ],
      },
    });
  });

  it('links leaders by position and group and unlinks on a broader scope', async () => {
    await page.viewport(1024, 800);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const leaders = [
      { id: 'one', name: 'Sound', group: 'Production', serviceId: 'late', leader: 'Jo' },
      { id: 'two', name: 'Sound', group: 'Welcome', serviceId: null, leader: 'Eli' },
    ];
    await render(workspace(verify, { plan, change, leaders }));
    await first.click();
    const position = page.getByRole('combobox', { name: 'Leader position' });
    await expect.element(position).toHaveTextContent('Production · Sound · 11:00 · Jo');
    await expect.element(position).toHaveTextContent('Welcome · Sound · Eli');
    await position.selectOptions('one');
    await expect.element(page.getByRole('checkbox', { name: '09:00' })).not.toBeChecked();
    await page.getByRole('checkbox', { name: /including future/u }).click();
    await expect.element(position).toHaveValue('');
    await position.selectOptions('two');
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: 3,
      order: { ...plan.order, items: [{ ...song, positionId: 'two', leader: 'Eli' }, reprise] },
    });
  });

  it('opens the exact linked item once and focuses published rows without editing', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>();
    const linked = { ...view, itemId: reprise.id, serviceId: 'late' };
    const screen = await render(workspace(verify, { plan, change, view: linked }));
    await expect.element(second).toHaveAttribute('aria-expanded', 'true');
    await button('Close').click();
    await screen.rerender(
      workspace(verify, { plan: { ...plan, version: 4 }, change, view: { ...linked } }),
    );
    await expect.element(save).not.toBeInTheDocument();
    await screen.rerender(workspace(verify, { plan, change, view: { ...linked, itemId: 'gone' } }));
    await expect.element(page.getByText(messages.Planner.missing_item)).toBeVisible();
    await expect.element(save).not.toBeInTheDocument();
    await screen.rerender(
      workspace(verify, {
        plan,
        change,
        view: { ...linked, published: true },
        canEdit: false,
      }),
    );
    await expect.element(page.getByRole('row', { name: /Not included at 09:00/u })).toHaveFocus();
    await expect.element(button('Add item')).not.toBeInTheDocument();
    await expect.element(save).not.toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
  });

  it('moves a dragged item using saved values after discarding an unrelated change', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    await render(workspace(verify, { plan, change }));
    await first.click();
    await key.fill('E');
    await userEvent.dragAndDrop(second, first);
    expect(change).not.toHaveBeenCalled();
    await button('Discard changes').click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: plan.version,
      order: { ...plan.order, items: [reprise, song] },
    });
  });

  it('requires a valid time and title before adding a reading to every service', async () => {
    await page.viewport(390, 740);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    await render(workspace(verify, { plan, change }));
    await button('Add item').click();
    await page.getByRole('combobox', { name: 'Item type' }).selectOptions('reading');
    await page.getByRole('textbox', { name: 'Scripture reference' }).fill('John 1');
    await page.getByRole('checkbox', { name: '09:00' }).click();
    await page.getByRole('checkbox', { name: '11:00' }).click();
    await save.click();
    await expect.element(page.getByText(messages.Planner.select_service)).toBeVisible();
    expect(change).not.toHaveBeenCalled();
    await page.getByRole('checkbox', { name: /including future/u }).click();
    await save.click();
    const saved = change.mock.calls[0]?.[0];
    expect(saved).toMatchObject({
      type: 'order',
      id: plan.id,
      version: 3,
      order: { items: [song, reprise, { kind: 'reading', title: 'John 1', serviceIds: null }] },
    });
  });

  async function renderWithScheduleLink(verify: PlannerActions['verify']) {
    const visit = vi.fn<(event: React.MouseEvent) => void>((event) => {
      event.preventDefault();
    });
    await render(
      <>
        <a href={new URL('/schedule', window.location.origin).href} onClick={visit}>
          Schedule link
        </a>
        {workspace(verify, { plan })}
      </>,
    );
    const link = page.getByRole('link', { name: 'Schedule link' });
    return { link, visit };
  }

  async function openHiddenPhonePrompt() {
    await page.viewport(320, 720);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const { link, visit } = await renderWithScheduleLink(verify);
    await button('Add item').click();
    const dialog = page.getByRole('dialog', { name: 'Add item' });
    const title = dialog.getByRole('textbox', { name: 'Title' });
    await title.fill('Private phone edit');
    verify.mockRejectedValueOnce(new Error('Offline'));
    window.dispatchEvent(new Event('focus'));
    const warning = page.getByText(messages.Planner.disconnected);
    await expect.element(warning).toBeVisible();
    await link.click();
    await expect.element(button('Keep editing')).toHaveFocus();
    expect(visit).not.toHaveBeenCalled();
    return { visit, warning, dialog, title };
  }

  it('resumes a link once after discarding a hidden phone edit', async () => {
    const { visit, dialog } = await openHiddenPhonePrompt();
    await button('Discard changes').click();
    await expect.poll(() => visit.mock.calls.length).toBe(1);
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
    await button('Refresh').click();
    await expect.element(button('Add item')).toBeVisible();
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it('keeps the navigation prompt accessible when the phone editor reconnects', async () => {
    const { visit, warning, title } = await openHiddenPhonePrompt();
    window.dispatchEvent(new Event('online'));
    await expect.element(warning).not.toBeInTheDocument();
    await expect.element(button('Keep editing')).toHaveFocus();
    await button('Keep editing').click();
    await expect.element(title).toHaveValue('Private phone edit');
    expect(visit).not.toHaveBeenCalled();
  });

  it('defers same-tab links outside Planner until changes are discarded', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const { link, visit } = await renderWithScheduleLink(verify);
    await first.click();
    await key.fill('E');
    await link.click();
    await button('Keep editing').click();
    expect(visit).not.toHaveBeenCalled();
    await link.click();
    await button('Discard changes').click();
    await expect.poll(() => visit.mock.calls.length).toBe(1);
    await expect.element(save).not.toBeInTheDocument();
  });

  it('saves keyboard moves, repeats and confirmed removals independently', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const closing = { ...reprise, placement: 'closing' as const };
    const original = { ...plan, order: { ...plan.order, items: [song, closing] } };
    const screen = await render(workspace(verify, { plan: original, change }));
    second.element().focus();
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    const moved = { ...plan.order, items: [closing, song] };
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      version: 3,
      id: plan.id,
      order: moved,
    });
    await screen.rerender(
      workspace(verify, { plan: { ...plan, version: 4, order: moved }, change }),
    );
    await expect.element(first).toHaveFocus();
    await expect.element(page.getByText('Light moved to position 1')).toBeVisible();
    const options = page.getByRole('button', { name: /Options for Light .*Occurrence 1/u });
    await options.click();
    await page.getByRole('menuitem', { name: 'Repeat item' }).click();
    const repeated = change.mock.calls[1]?.[0];
    if (repeated?.type !== 'order') {
      throw new Error('Expected repeat');
    }
    const [, copy] = repeated.order.items;
    expect(copy?.id).not.toBe(closing.id);

    expect(repeated).toMatchObject({
      version: 4,
      order: { items: [closing, { serviceIds: ['late'], placement: undefined }, song] },
    });
    await screen.rerender(
      workspace(verify, { plan: { ...plan, version: 5, order: repeated.order }, change }),
    );
    await options.click();
    await page.getByRole('menuitem', { name: 'Remove item' }).click();
    await expect.element(page.getByRole('alertdialog')).toBeVisible();
    expect(change).toHaveBeenCalledTimes(2);
    await button('Remove item').click();
    expect(change).toHaveBeenLastCalledWith({
      type: 'order',
      version: 5,
      id: plan.id,
      order: { ...plan.order, items: [copy, song] },
    });
  });

  const chart: Song = {
    id: 'acoustic',
    songId: 'light',
    title: 'Light',
    arrangement: 'Acoustic',
    revisionId: 'first',
    revision: 1,
    version: 2,
    key: 'D',
    tempo: 90,
    meter: '4/4',
    chart:
      '{start_of_verse}\n[D]Morning\n{end_of_verse}\n{start_of_chorus}\nLight\n{end_of_chorus}',
    artist: '',
    writer: '',
    language: '',
    credits: '',
    source: '',
    publishedAt: '2026-01-01T12:00:00Z',
    publishedBy: 'Sam',
    archived: false,
  };
  const pinned = {
    ...song,
    revisionId: chart.revisionId,
    sequence: [0, 1],
    resource: 'https://example.org/notes',
  };
  const musicPlan = { ...plan, order: { ...plan.order, items: [pinned, reprise] } };

  describe('Collection import', () => {
    const shared = { id: 'friday', title: 'Friday set', isPublic: true, count: 3, version: 1 };
    const own = { id: 'sunday', title: 'Sunday set', isPublic: false, count: 1, version: 2 };

    async function openImport() {
      const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
      const change = vi.fn<PlannerActions['change']>().mockResolvedValue('collection_unavailable');
      const collections = vi.fn<MusicActions['collections']>().mockResolvedValue([shared, own]);
      await render(workspace(verify, { plan, change, music: { ...library(chart), collections } }));
      await button('Import collection').click();
      const dialog = page.getByRole('dialog');
      const choices = dialog.getByRole('combobox', { name: 'Collection' });
      const submit = dialog.getByRole('button', { name: 'Import collection' });
      await expect.element(choices).toHaveTextContent('Friday set · Public · 3 items');
      await expect.element(choices).toHaveValue(shared.id);
      return { collections, dialog, choices, submit };
    }

    it('requires a new selection after a collection is unshared', async () => {
      const { collections, choices, submit } = await openImport();
      collections.mockResolvedValueOnce([own]);
      window.dispatchEvent(new Event('focus'));
      await expect.element(choices).not.toHaveTextContent(shared.title);
      await expect.element(choices).toHaveTextContent('Choose a collection');
      await expect.element(choices).toHaveValue('');
      await expect.element(submit).toBeDisabled();

      window.dispatchEvent(new Event('focus'));
      await expect.element(choices).toHaveTextContent(shared.title);
      await expect.element(submit).toBeDisabled();
      await choices.selectOptions(own.id);
      await expect.element(submit).toBeEnabled();

      collections.mockResolvedValue(null);
      window.dispatchEvent(new Event('focus'));
      await expect.element(choices).not.toBeInTheDocument();
      await expect.element(submit).toBeDisabled();
    });

    it('discards an outstanding refresh when the collection is unavailable on import', async () => {
      const { collections, dialog, choices, submit } = await openImport();
      const delayed = Promise.withResolvers<(typeof shared)[]>();
      collections.mockReturnValueOnce(delayed.promise);
      window.dispatchEvent(new Event('focus'));
      await submit.click();
      await expect.element(dialog.getByText(messages.Planner.collection_unavailable)).toBeVisible();
      await act(async () => {
        delayed.resolve([shared]);
        await delayed.promise;
      });
      await expect.element(choices).not.toBeInTheDocument();
      await expect.element(submit).toBeDisabled();
    });
  });

  const linkedCredit = { memberId: 'musician', leader: 'Max' };
  const uncredited = { memberId: undefined, leader: '' };

  it.each([
    {
      scenario: 'as a manual song without Songs access',
      music: false,
      musicians: undefined,
      expected: song,
    },
    {
      scenario: 'with its pin but no direct credit for an ordinary Songs editor',
      music: true,
      musicians: undefined,
      expected: pinned,
    },
    {
      scenario: 'with its pin and current musician credit for a coordinator',
      music: true,
      musicians: [{ userId: 'musician', name: 'Maxine' }],
      expected: { ...pinned, memberId: 'musician', leader: 'Maxine' },
    },
  ])('restores the last pinned song $scenario', async ({ music, musicians, expected }) => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue({ ...verified, music });
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const options = { change, music: music ? library(chart) : undefined, musicians };
    const order = { ...plan.order, items: [{ ...pinned, ...linkedCredit }, reprise] };
    const screen = await render(workspace(verify, { ...options, plan: { ...plan, order } }));
    await first.click();
    await page.getByRole('textbox', { name: 'Entrance cue' }).fill('Start now');
    const fresh = { ...plan, version: 4, order: { ...plan.order, items: [reprise] } };
    await screen.rerender(workspace(verify, { ...options, plan: fresh }));
    await button('Review latest draft').click();
    await button('Add as a new item').click();
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: fresh.version,
      order: {
        ...fresh.order,
        items: [reprise, { ...expected, id: expect.any(String), cue: 'Start now' }],
      },
    });
  });

  it.each([
    {
      scenario: 'keeps a renamed member linked',
      credit: linkedCredit,
      musicians: [{ userId: 'musician', name: 'Maxine' }],
      expected: { memberId: 'musician', leader: 'Maxine' },
    },
    {
      scenario: 'clears a departed member’s credit',
      credit: linkedCredit,
      musicians: [{ userId: 'other', name: 'Max' }],
      expected: uncredited,
    },
    {
      scenario: 'clears links for ordinary editors',
      credit: linkedCredit,
      musicians: undefined,
      expected: uncredited,
    },
    {
      scenario: 'preserves a typed credit',
      credit: { leader: 'Max' },
      musicians: undefined,
      expected: { memberId: undefined, leader: 'Max' },
    },
  ])('$scenario when repeating a song', async ({ credit, musicians, expected }) => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const original = { ...song, ...credit };
    const order = { ...plan.order, items: [original, reprise] };
    await render(
      workspace(verify, { plan: { ...plan, order }, change, music: library(chart), musicians }),
    );
    await page.getByRole('button', { name: /Options for Light .*Occurrence 1/u }).click();
    await page.getByRole('menuitem', { name: 'Repeat item' }).click();
    expect(change.mock.calls[0]?.[0]).toMatchObject({
      type: 'order',
      order: { items: [original, expected, reprise] },
    });
  });

  it('selects a song leader when the team only allows withdrawals', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    await render(
      workspace(verify, {
        plan,
        change,
        music: library(chart),
        musicians: [{ userId: 'musician', name: 'Max' }],
        team: { positions: [], withdrawOnly: true },
        schedule: vi.fn<ScheduleAction>(),
      }),
    );
    await first.click();
    await page
      .getByRole('combobox', { name: messages.Planner.song_leader })
      .selectOptions('musician');
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: plan.version,
      order: { ...plan.order, items: [{ ...song, memberId: 'musician', leader: 'Max' }, reprise] },
    });
  });

  it('reviews another revision without changing the pin, sequence or links', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    await render(workspace(verify, { plan: musicPlan, music: library(chart), change, songLink }));
    await first.click();
    const link = page.getByRole('link', { name: 'Open in Songs Opens in a new tab', exact: true });
    await expect.element(link).toHaveAttribute('href', '/songs/acoustic');
    await expect.element(link).toHaveAttribute('target', '_blank');
    await page.getByText('Review versions and chart').click();
    await page.getByRole('combobox', { name: /Arrangement/u }).selectOptions('second');
    await expect.element(button('Use this version')).toBeVisible();
    await page.getByRole('combobox', { name: 'Key' }).selectOptions('E');
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: 3,
      order: { ...plan.order, items: [{ ...pinned, key: 'E' }, reprise] },
    });
  });

  it('prompts for key review and saves the latest pin without Songs access', async () => {
    await page.viewport(1440, 960);
    const verify = vi
      .fn<PlannerActions['verify']>()
      .mockResolvedValue({ ...verified, music: false });
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const screen = await render(workspace(verify, { plan: musicPlan, change }));
    await first.click();
    const performanceKey = page.getByRole('combobox', { name: 'Key' });
    await performanceKey.selectOptions('E');
    await page.getByRole('textbox', { name: 'Entrance cue' }).fill('Start now');

    const latest = { ...song, revisionId: 'second', key: 'Am' };
    const order = { ...plan.order, items: [latest, reprise] };
    await screen.rerender(workspace(verify, { plan: { ...plan, version: 4, order }, change }));
    await button('Review latest draft').click();
    await expect.element(page.getByText(messages.Planner.reapply_key_hint)).toBeVisible();
    await button('Reapply changes').click();
    await expect.element(performanceKey).toHaveValue('Am');
    await performanceKey.selectOptions('Bm');
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: 4,
      order: {
        ...order,
        chartDetailsHidden: true,
        items: [{ ...latest, key: 'Bm', cue: 'Start now' }, reprise],
      },
    });
  });

  it('retains the saved chart after losing access during a revision change', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    await render(workspace(verify, { plan: musicPlan, music: library(chart), change }));
    await first.click();
    await page.getByText('Review versions and chart').click();
    await page.getByRole('combobox', { name: /Arrangement/u }).selectOptions('second');
    await button('Use this version').click();
    await expect.element(page.getByText('Pinned · Acoustic · v2')).toBeVisible();
    await page.getByRole('textbox', { name: 'Entrance cue' }).fill('Start now');
    verify.mockResolvedValue({ music: false, changed: false });
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText('Pinned · Acoustic · v2')).not.toBeInTheDocument();
    await save.click();
    expect(change.mock.calls[0]?.[0]).toMatchObject({
      type: 'order',
      order: {
        chartDetailsHidden: true,
        items: [{ ...song, revisionId: 'first', cue: 'Start now' }, reprise],
      },
    });
  });

  it('keeps unsaved rehearsal links hidden through archival and restores them on reapply', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const options = { plan: musicPlan, music: library(chart), change };
    const screen = await render(workspace(verify, options));
    await first.click();
    await page.getByText('More options', { exact: true }).click();
    const link = page.getByRole('textbox', { name: 'Rehearsal resource' });
    const resource = 'https://example.org/rehearsal';
    await link.fill(resource);
    verify.mockResolvedValue({ music: false, changed: true, musicSuspended: true });
    window.dispatchEvent(new Event('focus'));
    await expect.element(link).not.toBeInTheDocument();
    const archived = { ...musicPlan, archived: true, version: 4 };
    await screen.rerender(workspace(verify, { plan: archived, musicSuspended: true }));
    await expect.element(page.getByRole('article')).toHaveAttribute('data-unsaved', 'true');
    await expect.element(link).not.toBeInTheDocument();
    verify.mockResolvedValue(verified);
    await screen.rerender(workspace(verify, { ...options, plan: { ...musicPlan, version: 5 } }));
    await button('Review latest draft').click();
    await button('Reapply changes').click();
    await save.click();
    expect(change.mock.calls[0]?.[0]).toMatchObject({
      type: 'order',
      version: 5,
      order: { items: [{ ...pinned, resource }, reprise] },
    });
  });

  it('drops the previous musician’s key suggestion after reassignment', async () => {
    await page.viewport(1440, 960);
    const verify = vi.fn<PlannerActions['verify']>().mockResolvedValue(verified);
    const recall = vi
      .fn<NonNullable<MusicActions['recall']>>()
      .mockResolvedValueOnce({ date: '2025-03-02', key: 'G' })
      .mockResolvedValue(null);
    const music = { ...library(chart), recall };
    const assigned = (version: number, leader: string) => {
      const item = { ...pinned, positionId: 'piano', leader };
      const order = { ...musicPlan.order, items: [item, reprise] };
      return workspace(verify, { music, plan: { ...musicPlan, version, order } });
    };
    const screen = await render(assigned(3, 'Max'));
    await first.click();
    await expect.element(button('Use G')).toBeVisible();
    await page.getByRole('textbox', { name: 'Entrance cue' }).fill('Start now');
    await screen.rerender(assigned(4, 'Jo'));
    await expect.element(button('Use G')).not.toBeInTheDocument();
    await button('Review latest draft').click();
    await button('Reapply changes').click();
    await vi.waitFor(() => {
      expect(recall).toHaveBeenCalledTimes(2);
    });
    await expect.element(button('Use G')).not.toBeInTheDocument();
  });

  it('removes protected fields on revocation and saves remaining edits with the hidden marker', async () => {
    await page.viewport(1440, 960);
    const verify = vi
      .fn<PlannerActions['verify']>()
      .mockResolvedValue({ ...verified, music: false });
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('unavailable');
    const archivedLink = vi.fn<(id: string) => string>();
    await render(
      workspace(verify, {
        plan: musicPlan,
        music: library({ ...chart, archived: true }),
        change,
        songLink: archivedLink,
      }),
    );
    await first.click();
    await expect.element(page.getByText('Pinned · Acoustic · v1')).toBeVisible();
    expect(archivedLink).not.toHaveBeenCalled();
    await page.getByRole('textbox', { name: 'Entrance cue' }).fill('Start now');
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText('Pinned · Acoustic · v1')).not.toBeInTheDocument();
    await expect
      .element(page.getByRole('textbox', { name: 'Entrance cue' }))
      .toHaveValue('Start now');
    await save.click();
    expect(change).toHaveBeenCalledExactlyOnceWith({
      type: 'order',
      id: plan.id,
      version: 3,
      order: {
        ...plan.order,
        chartDetailsHidden: true,
        items: [{ ...song, revisionId: 'first', cue: 'Start now' }, reprise],
      },
    });
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
    await expect.element(page.getByRole('article')).not.toBeInTheDocument();
  });
});
