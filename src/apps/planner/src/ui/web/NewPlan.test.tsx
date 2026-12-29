import { fullPermissionSet } from '@sundae/libs/registry';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { plannerApp } from '../../AppDefinition';
import type { DraftAction, DraftOptions, PlannerActions, PlannerView } from '../../contracts';
import english from '../../locales/en.json';
import { plannerRights } from '../../permissions';
import { blankDraft, newPlan } from './DraftFixture';
import { NewPlan } from './NewPlan';
import { PlannerWorkspace } from './PlannerWorkspace';

const service = {
  id: 'sun',
  name: 'Sunday worship',
  time: '09:00',
  version: 1,
  venue: 'Main hall',
  timezone: 'America/New_York',
};
const evening = {
  ...service,
  id: 'evensong',
  name: 'Evening prayer',
  time: '18:00',
  venue: 'Chapel',
};
const plans = [
  { id: 'may', title: 'Living water', date: '2027-05-09', version: 3 },
  { id: 'april', title: 'Easter', date: '2027-04-04', version: 1 },
];
const templates = [{ id: 'family', name: 'Family service' }];
const draft: DraftAction = async (request) => {
  const type = request.serviceTypeId === service.id ? service : evening;
  const source = request.source ?? { kind: 'previous', id: 'may', version: 3 };
  const blank = source.kind === 'blank';
  const previous = source.kind === 'previous' && plans.find((row) => row.id === source.id);
  const base = newPlan(type);
  return await Promise.resolve({
    plans,
    templates,
    source,
    preview: {
      fingerprint: source.kind,
      items: { blank: 0, previous: 7, template: 3 }[source.kind],
      positions: blank ? 2 : 9,
      manual: 0,
      plan: {
        ...base,
        date: request.day ?? '2027-05-16',
        title: previous ? previous.title : '',
        notes: previous ? 'Private notes' : '',
        times: blank
          ? base.times
          : [
              {
                id: 'practice',
                kind: 'rehearsal',
                dayOffset: -2,
                time: '19:00',
                label: '',
              },
              ...base.times,
              {
                id: 'late',
                kind: 'service',
                dayOffset: 0,
                time: '11:00',
                label: '',
              },
            ],
      },
    },
  });
};

function workspace(
  options: {
    load?: DraftAction;
    change?: PlannerActions['change'];
    repeat?: PlannerActions['repeat'];
    navigate?: (view: PlannerView) => void;
  } = {},
) {
  return (
    <IntlProvider locale="en" messages={english} timeZone="UTC">
      <div data-slot="workspace-content" className="@container p-4">
        <PlannerWorkspace
          workspaceKey="north"
          churchName="North"
          rights={plannerRights(fullPermissionSet([plannerApp]))}
          view={{ tab: 'upcoming', page: 0 }}
          snapshot={{
            types: [service, evening],
            timezone: service.timezone,
            plans: [],
            hasNext: false,
          }}
          actions={{
            verify: vi
              .fn<PlannerActions['verify']>()
              .mockResolvedValue({ music: false, changed: false }),
            change: options.change ?? vi.fn<PlannerActions['change']>(),
            draft: options.load ?? draft,
            repeat: options.repeat,
          }}
          getMemberLink={() => ''}
          onNavigate={options.navigate ?? vi.fn<() => void>()}
          onRefresh={vi.fn<() => void>()}
          onTemplates={vi.fn<() => void>()}
        />
      </div>
    </IntlProvider>
  );
}

const button = (name: string) => page.getByRole('button', { name, exact: true });
const preview = page.getByRole('complementary', { name: 'Plan preview' });
const disclosure = 'More details and schedule';

describe(NewPlan, () => {
  it('starts the first plan with service defaults when neither source exists', async () => {
    await render(workspace({ load: blankDraft(service) }));
    await button('New plan').click();

    await expect.element(page.getByRole('radio', { name: 'Previous plan' })).toBeDisabled();
    await expect.element(page.getByRole('radio', { name: 'Template' })).toBeDisabled();
    await expect.element(page.getByRole('radio', { name: 'Blank plan' })).toBeChecked();
    await expect.element(preview).toHaveTextContent('09:00');
    await expect.element(button('Create plan')).toBeEnabled();
  });

  it('preserves the edited title when reloading a changed source', async () => {
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('conflict');
    const load = vi.fn<DraftAction>(draft);
    await render(workspace({ change, load }));
    await button('New plan').click();
    await page.getByLabelText('Plan title').fill('Edited');
    await button('Create plan').click();
    await button('Reload source').click();

    expect(load.mock.lastCall?.[0]).toMatchObject({
      refresh: true,
      source: { kind: 'previous', id: 'may' },
    });
    await expect.element(preview).toHaveTextContent('Edited');
    expect(change).toHaveBeenCalledOnce();
  });

  it('updates dated calls and services before opening the selected copy', async () => {
    const change = vi.fn<PlannerActions['change']>().mockResolvedValue('ok');
    const navigate = vi.fn<(view: PlannerView) => void>();
    await render(workspace({ change, navigate }));
    await button('New plan').click();

    await expect.element(preview).toHaveTextContent('Fri, May 14 · 19:00');
    await expect.element(preview).toHaveTextContent('09:00 and 11:00');
    await expect.element(preview).toHaveTextContent('Main hall · America/New York');
    await expect.element(preview).toHaveTextContent('7 items');
    await expect.element(preview).toHaveTextContent('9 unassigned positions');
    await expect.element(preview).toHaveTextContent('No invitations will be sent.');

    await page.getByRole('combobox', { name: 'Copy from' }).selectOptions('april');

    await expect.element(page.getByLabelText('Plan title')).toHaveValue('Easter');

    await page.getByLabelText('Service date').fill('2027-05-23');
    await page.getByLabelText('Plan title').fill('At the well');
    await page.getByText(disclosure).click();
    await page.getByLabelText('Venue').fill('Chapel');
    await page.getByLabelText('Rehearsal', { exact: true }).fill('18:30');
    await page.getByLabelText('Start date').last().fill('2027-05-24');

    await expect.element(preview).toHaveTextContent('Fri, May 21 · 18:30');
    await expect.element(preview).toHaveTextContent('Mon, May 24 · 11:00');
    await expect.element(preview).toHaveTextContent('Chapel');

    await button('Create plan').click();
    const saved = change.mock.calls[0]?.[0];

    expect(saved).toMatchObject({
      type: 'plan',
      basis: { source: { kind: 'previous', id: 'april', version: 1 } },
      plan: {
        title: 'At the well',
        venue: 'Chapel',
        date: '2027-05-23',
        version: 0,
      },
    });
    expect(navigate).toHaveBeenCalledWith(
      expect.objectContaining({ plan: saved?.type === 'plan' && saved.plan.id }),
    );
  });

  it('applies the selected service defaults and ignores a late template response', async () => {
    const pending = Promise.withResolvers<DraftOptions | null>();
    const load: DraftAction = async (request) =>
      request.source?.kind === 'template' ? await pending.promise : await draft(request);
    await render(workspace({ load }));
    await button('New plan').click();
    await page.getByLabelText('Plan title').fill('An evening service');
    await page.getByRole('radio', { name: 'Template' }).click();

    await expect.element(button('Create plan')).not.toBeInTheDocument();

    await page.getByRole('combobox', { name: 'Service type' }).selectOptions(evening.id);

    await expect.element(preview).toHaveTextContent('18:00');

    pending.resolve(
      await draft({
        serviceTypeId: service.id,
        source: { kind: 'template', id: 'family' },
      }),
    );

    await expect.element(page.getByRole('radio', { name: 'Blank plan' })).toBeChecked();
    await expect.element(preview).toHaveTextContent('Chapel');
    await expect.element(preview).toHaveTextContent('0 items');
    await expect.element(preview).toHaveTextContent('An evening service');
  });

  it('reviews only available dates and retains the template when switching tabs by keyboard', async () => {
    const repeat = vi
      .fn<NonNullable<PlannerActions['repeat']>>()
      .mockResolvedValueOnce({
        fingerprint: 'review',
        dates: [{ date: '2027-05-16', skip: 'duplicate_date' }, { date: '2027-05-23' }],
      })
      .mockResolvedValueOnce('ok');
    await render(workspace({ repeat }));
    await button('New plan').click();
    await page.getByRole('radio', { name: 'Template' }).click();

    await expect.element(preview).toHaveTextContent('3 items');

    await page.getByRole('tab', { name: 'One date' }).click();
    await userEvent.keyboard('{ArrowRight}');
    await page.getByLabelText('Dates to review').fill('2');
    await button('Review dates').click();

    await expect.element(page.getByText('Already planned')).toBeVisible();
    await expect.element(preview).toHaveTextContent('Fri, May 21 · 19:00');

    await page.getByLabelText('Theme').fill('Grace');
    await button('Create plans').click();

    expect(repeat.mock.lastCall).toMatchObject([
      {
        first: '2027-05-16',
        end: { count: 2 },
        draft: {
          basis: { source: { kind: 'template', id: 'family' } },
          plan: { notes: '' },
        },
        lessons: { '2027-05-23': { theme: 'Grace', scripture: '' } },
      },
      'review',
    ]);
  });
});
