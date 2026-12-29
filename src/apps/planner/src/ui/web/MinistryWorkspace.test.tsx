import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { MinistryAction, MinistryDirectory } from '../../contracts';
import messages from '../../locales/en.json';
import { MinistryWorkspace } from './MinistryWorkspace';

const person = { userId: 'grace', name: 'Grace Park', generation: 'current' };
const team = {
  id: 'band',
  name: 'Band',
  version: 3,
  serviceTypeIds: ['sun'],
  members: [],
  positions: [
    { id: 'keys', name: 'Keys', needed: 2 },
    { id: 'bass', name: 'Bass', needed: 1 },
  ],
};
const directory: MinistryDirectory = {
  teams: [team],
  people: [person],
  types: [
    { id: 'sun', name: 'Sunday' },
    { id: 'wed', name: 'Wednesday' },
  ],
};

function workspace(onSave: MinistryAction, data = directory) {
  return (
    <IntlProvider locale="en" messages={messages} timeZone="UTC">
      <MinistryWorkspace directory={data} churchName="North" onSave={onSave} />
    </IntlProvider>
  );
}

describe(MinistryWorkspace, () => {
  it('shows setup guidance only until the first team exists', async () => {
    const save = vi.fn<MinistryAction>();
    const screen = await render(workspace(save, { ...directory, teams: [] }));
    const hint = page.getByText(messages.Planner.ministry_hint);

    await expect.element(hint).toBeVisible();

    await screen.rerender(workspace(save));

    await expect.element(hint).not.toBeInTheDocument();
  });

  it('creates a shared team and adds a named position on a phone', async () => {
    await page.viewport(375, 750);
    const save = vi.fn<MinistryAction>().mockResolvedValue('ok');
    await render(workspace(save));
    await page.getByRole('button', { name: 'New team' }).click();
    const dialog = page.getByRole('dialog');

    await expect.element(dialog).toHaveAccessibleDescription(messages.Planner.ministry_defaults);

    await dialog.getByLabelText('Team name').fill('Hospitality');
    await dialog.getByRole('checkbox', { name: 'Sunday' }).click();
    await dialog.getByRole('checkbox', { name: 'Wednesday' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Hospitality',
        version: 0,
        serviceTypeIds: ['sun', 'wed'],
      }),
    );

    await page.getByRole('button', { name: 'Add position' }).click();

    await expect.element(dialog).toHaveAccessibleDescription(messages.Planner.ministry_defaults);

    await dialog.getByLabelText('Position', { exact: true }).fill('Drums');
    await dialog.getByLabelText('Default number needed').fill('2');
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    expect(save).toHaveBeenLastCalledWith({
      type: 'role',
      id: team.id,
      name: 'Drums',
      needed: 2,
      version: 3,
    });
  });

  it('qualifies one leader for multiple roles and keeps qualifications when deactivating', async () => {
    const save = vi.fn<MinistryAction>().mockResolvedValue('ok');
    const screen = await render(workspace(save));
    await page.getByRole('button', { name: 'Add member' }).click();
    const dialog = page.getByRole('dialog');

    await expect.element(dialog).toHaveAccessibleDescription(messages.Planner.member_hint);

    await dialog.getByRole('combobox').selectOptions(person.userId);
    await dialog.getByRole('checkbox', { name: 'Team leader' }).click();
    await dialog.getByRole('checkbox', { name: 'Keys' }).click();
    await dialog.getByRole('checkbox', { name: 'Bass' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    const member = {
      userId: person.userId,
      leader: true,
      active: true,
      positionIds: ['keys', 'bass'],
    };
    const edit = {
      type: 'member',
      id: team.id,
      version: 3,
      generation: person.generation,
      ...member,
    };

    expect(save).toHaveBeenCalledWith(edit);

    await screen.rerender(
      workspace(save, { ...directory, teams: [{ ...team, version: 4, members: [member] }] }),
    );
    await page.getByRole('button', { name: 'Edit Grace Park' }).click();
    await dialog.getByRole('checkbox', { name: 'Active member' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    expect(save).toHaveBeenLastCalledWith({ ...edit, version: 4, active: false });
  });
});
