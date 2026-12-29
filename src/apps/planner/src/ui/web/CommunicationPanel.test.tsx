import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type {
  CommunicationActions,
  Communications,
  PlannerResult,
  ScheduleAction,
} from '../../contracts';
import messages from '../../locales/en.json';
import { CommunicationPanel } from './CommunicationPanel';
import { ScheduleWorkspace } from './ScheduleWorkspace';

const rule = {
  teamId: 'band',
  version: 2,
  service: 60,
  rehearsal: 90,
  gap: 180,
  requestText: 'Join us',
  reminderText: 'Bring music',
  messageText: 'Hello',
};
const data: Communications = {
  inbox: [],
  deviceCount: 0,
  teams: [{ id: 'band', name: 'Band', member: true, canReopen: true, rule }],
  preferences: {
    locale: 'en',
    email: true,
    changes: true,
    leaders: true,
    messages: true,
    reminders: true,
    chat: false,
  },
};
async function panel(teams = data.teams) {
  const save = vi.fn<CommunicationActions['save']>().mockResolvedValue('ok');
  const load = vi.fn<CommunicationActions['load']>().mockResolvedValue({
    ...data,
    inbox: [
      {
        id: 'post',
        createdAt: '2026-03-08T12:00:00Z',
        kind: 'chat',
        body: 'Meet at noon',
        teamId: 'band',
      },
    ],
  });
  const push = vi.fn<(enable: boolean) => Promise<PlannerResult>>().mockResolvedValue('ok');
  await render(
    <IntlProvider messages={messages} locale="en" timeZone="UTC">
      <ScheduleWorkspace
        churchName="North"
        personal={{ page: 0, hasNext: false, calendarGeneration: null, dates: [], duties: [] }}
        onChange={vi.fn<ScheduleAction>()}
        onRefresh={vi.fn<() => void>()}
        communications={{ ...data, teams }}
        communication={{ save, load, locales: ['en', 'sv'], scheduler: false }}
        onPlan={vi.fn<() => void>()}
        onPush={push}
      />
    </IntlProvider>,
  );
  return { save, load, push };
}

describe(CommunicationPanel, () => {
  it('shows volunteers the reminder status and keeps conversations ahead of settings', async () => {
    await page.viewport(320, 680);
    await panel([{ id: 'band', name: 'Band', member: true }]);

    await expect.element(page.getByText(messages.Planner.reminders_paused)).toBeVisible();
    await expect.element(page.getByText(messages.Planner.scheduler_off)).not.toBeInTheDocument();

    page.getByText('Team conversations and settings').element().focus();
    await userEvent.keyboard('{Tab}');

    await expect.element(page.getByText('Notification settings')).toHaveFocus();
  });

  it('posts to the selected team and refreshes the private discussion', async () => {
    await page.viewport(320, 680);
    const { save, load } = await panel();
    await page.getByText('Team conversations and settings').click();
    await page.getByRole('textbox', { name: 'Team chat' }).fill('Meet at noon');
    await page.getByRole('button', { name: 'Post to team chat' }).click();

    expect(save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ teamId: 'band', type: 'chat', body: 'Meet at noon' }),
    );
    expect(load).toHaveBeenCalledExactlyOnceWith('band');
    await expect.element(page.getByText('Meet at noon')).toBeVisible();
  });

  it.each(['notify', 'refill'])(
    'saves lead times and the %s policy with the reviewed team version',
    async (declines) => {
      const { save } = await panel();

      await expect.element(page.getByText(messages.Planner.scheduler_off)).toBeVisible();

      await page.getByText('Team conversations and settings').click();
      await page.getByText('Reminders and templates').click();
      await page
        .getByRole('combobox', { name: 'When someone declines or withdraws' })
        .selectOptions(declines);
      await page.getByRole('spinbutton', { name: 'Rehearsal reminder' }).fill('45');
      await page.getByRole('textbox', { name: 'Team message template' }).fill('Welcome');
      await page.getByRole('button', { name: 'Save changes' }).click();

      expect(save).toHaveBeenCalledExactlyOnceWith({
        type: 'rule',
        rule: { ...rule, rehearsal: 45, messageText: 'Welcome', declines },
      });
    },
  );

  it('registers a device only after the user opts in', async () => {
    const { save, push } = await panel();
    await page.getByText('Notification settings').click();
    await page.getByRole('checkbox', { name: 'Email my verified address' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();

    expect(save).toHaveBeenCalledExactlyOnceWith({
      type: 'preferences',
      preferences: { ...data.preferences, email: false },
    });
    expect(push).not.toHaveBeenCalled();

    await page.getByRole('button', { name: 'Enable on this device' }).click();

    expect(push).toHaveBeenCalledExactlyOnceWith(true);
  });
});
