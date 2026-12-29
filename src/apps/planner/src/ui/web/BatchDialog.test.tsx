import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { Overview, OverviewActions, PlannerResult } from '../../contracts';
import messages from '../../locales/en.json';
import { dateAtOffset } from '../../Schedule';
import { BatchDialog } from './BatchDialog';
import { blankDraft } from './DraftFixture';
import { CreationWorkspace, NewPlan } from './NewPlan';

const plans = [
  { id: 'one', version: 1 },
  { id: 'two', version: 2 },
];

const sunday = {
  id: 'sun',
  version: 1,
  name: 'Sunday',
  venue: 'Hall',
  timezone: 'UTC',
  time: '10:00',
};
const overview: Overview = {
  period: { from: '2030-03-03', to: '2030-03-31' },
  compare: false,
  types: [sunday],
  plans: [],
  columns: [],
};

function canUnload() {
  return window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}

function Series(props: {
  onBatch: OverviewActions['batch'];
  onPeriod?: () => void;
  disconnected?: boolean;
}) {
  const [type] = overview.types;
  return (
    type && (
      <CreationWorkspace
        disconnected={props.disconnected}
        types={overview.types}
        draft={blankDraft(type)}
        onRepeat={props.onBatch}
        onPeriod={props.onPeriod ?? vi.fn<() => void>()}
      >
        <NewPlan multiple initial={type} day={overview.period.from} />
      </CreationWorkspace>
    )
  );
}

describe(BatchDialog, () => {
  it('keeps reviewed themes and scripture until the editor confirms dismissal', async () => {
    const batch = vi.fn<OverviewActions['batch']>().mockResolvedValue({
      fingerprint: 'review',
      dates: [{ date: overview.period.from }],
    });
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <Series onBatch={batch} />
      </IntlProvider>,
    );
    const trigger = page.getByRole('button', { name: 'Plan multiple services' });
    await trigger.click();
    await page.getByRole('button', { name: 'Review dates' }).click();
    const theme = page.getByRole('textbox', { name: 'Theme' });
    const scripture = page.getByRole('textbox', { name: 'Scripture' });
    await theme.fill('Exodus');
    await scripture.fill('Exodus 12');
    await userEvent.keyboard('{Escape}');
    await page.getByRole('button', { name: 'Keep editing' }).click();

    await expect.element(theme).toHaveValue('Exodus');
    await expect.element(scripture).toHaveValue('Exodus 12');

    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Services', exact: true }).click();
    await page.getByRole('button', { name: 'Discard changes' }).click();

    await expect.element(trigger).toHaveFocus();
    expect(canUnload()).toBeTruthy();
    expect(batch).toHaveBeenCalledOnce();
  });

  it('keeps lessons local when reviewing a shifted 52-week series', async () => {
    const dates = Array.from({ length: 53 }, (_, week) => ({
      date: dateAtOffset(overview.period.from, week * 7),
    }));
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({ fingerprint: 'initial', dates: dates.slice(0, 52) })
      .mockResolvedValueOnce({ fingerprint: 'shifted', dates: dates.slice(1) })
      .mockResolvedValueOnce({
        fingerprint: 'final',
        dates: [{ date: '2030-03-10', skip: 'duplicate_date' }, ...dates.slice(2)],
      })
      .mockResolvedValueOnce('ok');
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <Series onBatch={batch} />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Plan multiple services' }).click();
    await page.getByLabelText('Dates to review').fill('52');
    const review = page.getByRole('button', { name: 'Review dates' });
    const edit = page.getByRole('button', { name: 'Edit', exact: true });
    const themes = page.getByRole('textbox', { name: 'Theme' });
    await review.click();
    for (let week = 0; week < 52; week += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each edit updates the same lesson map.
      await themes.nth(week).fill(`Week ${week + 1}`);
    }

    await edit.click();
    await page.getByLabelText('First service date').fill('2030-03-10');
    await review.click();

    expect(batch.mock.lastCall?.[0]).not.toHaveProperty('lessons');
    await expect.element(themes.first()).toHaveValue('Week 2');

    await themes.last().fill('Week 53');
    await edit.click();
    await review.click();

    expect(batch.mock.lastCall?.[0]).not.toHaveProperty('lessons');
    await expect.element(themes.last()).toHaveValue('Week 53');

    await page.getByRole('button', { name: 'Create plans' }).click();
    const lessons = Object.fromEntries(
      dates.slice(2).map(({ date }, i) => [date, { theme: `Week ${i + 3}`, scripture: '' }]),
    );

    expect(batch.mock.lastCall?.[0]).toHaveProperty('lessons', lessons);
    expect(batch.mock.lastCall?.[1]).toBe('final');
  });

  it('protects reviewed weeks after a save fails during a disconnect', async () => {
    const creation = Promise.withResolvers<PlannerResult>();
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({
        fingerprint: 'review',
        dates: [{ date: '2030-03-03' }, { date: '2030-03-10' }],
      })
      .mockReturnValueOnce(creation.promise)
      .mockResolvedValueOnce('ok');
    const period = vi.fn<() => void>();
    const dialog = (disconnected: boolean) => (
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <Series onBatch={batch} onPeriod={period} disconnected={disconnected} />
      </IntlProvider>
    );
    const view = await render(dialog(false));
    await page.getByRole('button', { name: 'Plan multiple services' }).click();
    await page.getByRole('button', { name: 'Review dates' }).click();
    const themes = page.getByRole('textbox', { name: 'Theme' });
    await themes.first().fill('First week');
    await themes.last().fill('Second week');
    const input = themes.first().element();
    const create = page.getByRole('button', { name: 'Create plans' });
    await create.click();
    await view.rerender(dialog(true));

    await expect.element(input).not.toBeVisible();
    expect(canUnload()).toBeFalsy();

    creation.resolve('failed');

    await expect.element(input).toBeEnabled();

    const proceed = vi.fn<() => void>();
    document.dispatchEvent(
      new CustomEvent('sundae:before-navigate', { cancelable: true, detail: { proceed } }),
    );
    await page.getByRole('button', { name: 'Keep editing' }).click();

    await expect.element(input).not.toBeVisible();
    expect(proceed).not.toHaveBeenCalled();

    await view.rerender(dialog(false));

    await expect.element(themes.first()).toHaveValue('First week');
    await expect.element(themes.last()).toHaveValue('Second week');

    await create.click();

    expect(period).toHaveBeenCalledOnce();
    expect(canUnload()).toBeTruthy();
  });

  it('filters volunteers by position and service type and resets turns on change', async () => {
    const role = {
      name: 'Sound',
      group: 'Production',
      time: null,
      serviceTypeId: sunday.id,
      teamId: 'team',
      teamPositionId: 'sound',
      seat: 1,
    };
    const people = ['Grace', 'Sam', 'Jo'].map((name) => ({
      userId: name,
      name,
      dates: [],
      assigned: 0,
      pending: 0,
      accepted: 0,
    }));
    const midweek = { ...sunday, id: 'wed', name: 'Midweek' };
    const sound = {
      id: role.teamPositionId,
      name: role.name,
      needed: 1,
      eligible: ['Grace', 'Jo'],
    };
    const slides = { id: 'slides', name: 'Slides', needed: 1, eligible: ['Sam'] };
    const lineup = { teamId: role.teamId, name: role.group, serviceTypeId: sunday.id };
    const host = { name: 'Host', time: null, serviceTypeId: midweek.id };
    const team = {
      roles: [
        role,
        { ...role, name: slides.name, teamPositionId: slides.id },
        { ...role, serviceTypeId: midweek.id },
        host,
        { ...host, serviceTypeId: sunday.id },
      ],
      lineupTeams: [
        { ...lineup, roles: [sound, slides] },
        { ...lineup, serviceTypeId: midweek.id, roles: [{ ...sound, eligible: ['Jo'] }] },
      ],
      customExclusions: { [midweek.id]: ['Grace'] },
      people,
    };
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <BatchDialog
          roles={team.roles.map((row) => ({ ...row, plans }))}
          overview={{ ...overview, types: [sunday, midweek], team }}
          onBatch={vi.fn<OverviewActions['batch']>()}
        />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Rotate volunteers' }).click();
    const position = page.getByRole('combobox', { name: 'Position' });
    const grace = page.getByRole('checkbox', { name: 'Grace' });
    const sam = page.getByRole('checkbox', { name: 'Sam' });
    const jo = page.getByRole('checkbox', { name: 'Jo' });

    await expect.element(sam).not.toBeInTheDocument();
    await expect.element(jo).toBeVisible();

    await grace.click();
    await position.selectOptions('1');

    await expect.element(grace).not.toBeInTheDocument();
    await expect.element(sam).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Review dates' })).toBeDisabled();

    await position.selectOptions('2');

    await expect.element(grace).not.toBeInTheDocument();
    await expect.element(sam).not.toBeInTheDocument();
    await expect.element(jo).toBeVisible();

    await position.selectOptions('3');

    await expect.element(grace).not.toBeInTheDocument();
    await expect.element(sam).toBeVisible();
    await expect.element(jo).toBeVisible();

    await position.selectOptions('4');

    await expect.element(grace).toBeVisible();
  });

  it('retains the selected team for matching roles through review and assignment', async () => {
    const role = { name: 'Sound', time: '10:00', serviceTypeId: 'sun' };
    const people = [
      { userId: 'grace', name: 'Grace', dates: [], assigned: 0, pending: 0, accepted: 0 },
    ];
    const team = {
      roles: [{ ...role, group: 'Worship' }, { ...role, group: 'Production' }, role],
      people,
    };
    const date = overview.period.from;
    const plan = {
      id: 'one',
      title: 'Family service',
      times: ['10:00'],
      timezone: 'UTC',
      venue: 'Hall',
    };
    const other = { ...plan, id: 'two', title: '', venue: 'Chapel' };
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({
        fingerprint: 'review',
        dates: [
          { date, plan, userId: 'grace' },
          { date, plan: other, skip: 'occupied' },
        ],
      })
      .mockResolvedValueOnce('ok');
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <BatchDialog
          roles={team.roles.map((row) => ({ ...row, plans }))}
          overview={{ ...overview, team }}
          onBatch={batch}
        />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Rotate volunteers' }).click();
    const position = page.getByRole('combobox', { name: 'Position' });

    await expect.element(position).toHaveTextContent('Production · Sound · 10:00');

    await position.selectOptions('2');

    await expect.element(position).toHaveValue('2');

    await position.selectOptions('1');
    await page.getByRole('checkbox', { name: 'Grace' }).click();

    await expect.element(position).toHaveValue('1');
    expect(canUnload()).toBeFalsy();

    await page.getByRole('button', { name: 'Review dates' }).click();

    await expect
      .element(page.getByText('Production · Sound · 10:00', { exact: true }))
      .toBeVisible();

    const entries = page.getByRole('dialog').getByRole('listitem');

    await expect.element(entries.first()).toHaveTextContent(/Family service.*10:00.*Hall.*Grace/u);
    await expect
      .element(entries.last())
      .toHaveTextContent(/Sunday · 10:00.*Chapel.*Already assigned/u);

    await page.getByRole('button', { name: 'Assign volunteers' }).click();

    expect(canUnload()).toBeTruthy();

    const rotation = {
      ...overview.period,
      ...role,
      group: 'Production',
      type: 'rotate',
      plans,
      every: 1,
      users: ['grace'],
    };

    expect(batch.mock.calls).toStrictEqual([
      [rotation, undefined],
      [rotation, 'review'],
    ]);
  });

  it('disables reviewed theme and scripture while creating plans', async () => {
    const creation = Promise.withResolvers<PlannerResult>();
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({ fingerprint: 'review', dates: [{ date: overview.period.from }] })
      .mockReturnValueOnce(creation.promise);
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <Series onBatch={batch} />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Plan multiple services' }).click();
    await page.getByRole('button', { name: 'Review dates' }).click();
    const theme = page.getByRole('textbox', { name: 'Theme' });
    const scripture = page.getByRole('textbox', { name: 'Scripture' });

    expect(canUnload()).toBeTruthy();

    await theme.fill('Freedom');
    await scripture.fill('Exodus 12');
    await page.getByRole('button', { name: 'Create plans' }).click();

    await expect.element(theme).toBeDisabled();
    await expect.element(scripture).toBeDisabled();
    expect(canUnload()).toBeFalsy();

    creation.resolve('failed');

    await expect.element(theme).toBeEnabled();
    await expect.element(scripture).toBeEnabled();
    await expect.element(theme).toHaveValue('Freedom');
    await expect.element(scripture).toHaveValue('Exodus 12');
    expect(canUnload()).toBeFalsy();
  });
});
