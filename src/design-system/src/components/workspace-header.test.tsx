import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Surface } from './surface';
import { WorkspaceSearch } from './workspace-header';

const pages = ['Preferences', 'Churches', 'Users'];

function Workspace() {
  const [opened, setOpened] = useState<string>();
  return (
    <Surface data-theme="stage">
      <WorkspaceSearch
        label="Search workspace"
        description="Jump to a page or run an action."
        placeholder="Search pages, apps and actions"
        emptyLabel="No matching pages."
        groups={[
          {
            id: 'pages',
            name: 'Pages',
            items: pages.map((name) => ({
              id: name,
              name,
              onSelect: () => {
                setOpened(name);
              },
            })),
          },
          {
            id: 'account',
            name: 'Account',
            items: [
              {
                id: 'sign-out',
                name: 'Sign out',
                onSelect: () => {
                  setOpened('Sign out');
                },
              },
            ],
          },
        ]}
      />
      <h1>{opened ?? 'Nothing opened'}</h1>
    </Surface>
  );
}

describe(WorkspaceSearch, () => {
  it('opens the palette with the keyboard shortcut and runs the chosen command', async () => {
    await render(<Workspace />);

    await expect.element(page.getByRole('combobox')).not.toBeInTheDocument();

    await userEvent.keyboard('{Control>}k{/Control}');
    const search = page.getByRole('combobox', { name: 'Search workspace' });

    await expect.element(search).toBeVisible();

    await userEvent.fill(search, 'nowhere');

    await expect.element(page.getByText('No matching pages.')).toBeVisible();

    await userEvent.fill(search, 'chur');

    await expect.element(page.getByRole('option', { name: 'Churches' })).toBeVisible();
    await expect.element(page.getByRole('option', { name: 'Users' })).not.toBeInTheDocument();

    await userEvent.keyboard('{Enter}');

    await expect.element(page.getByRole('heading', { name: 'Churches' })).toBeVisible();
    await expect.element(search).not.toBeInTheDocument();
  });

  it('groups commands and clears the query between visits', async () => {
    await render(<Workspace />);
    await userEvent.click(page.getByRole('button', { name: 'Search workspace' }));
    const search = page.getByRole('combobox');
    await userEvent.fill(search, 'out');
    await userEvent.click(page.getByRole('option', { name: 'Sign out' }));

    await expect.element(page.getByRole('heading', { name: 'Sign out' })).toBeVisible();

    await userEvent.click(page.getByRole('button', { name: 'Search workspace' }));

    await expect.element(page.getByRole('combobox')).toHaveValue('');
    await expect.element(page.getByRole('group', { name: 'Account' })).toBeInTheDocument();
  });
});
