import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { WorkspaceHeader } from '@sundae/design-system/components/workspace-header';
import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { storyMessages } from './messages';
import { ServicePlanner } from './Planner';

const meta = preview.meta({
  title: 'Components/Navigation/Workspace header',
  subcomponents: { WorkspaceHeader, WorkspacePageHeader },
  tags: ['fictional', 'workspace'],
  render: ServicePlanner,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `WorkspaceShell places the organization beside the wordmark, centers the current app over the page and keeps search, notifications and the account menu on the right. On smaller screens the shortcuts move into All apps and the sidebar opens in a drawer.

The [composition guide](?path=/docs/introduction-getting-started--docs#compose-workspace-navigation) covers the header, sidebar and page title. These examples show them together in the service planner.`,
      },
    },
  },
});

export const Overview = meta.story({});

export const FindUnpinnedPage = meta.story({
  globals: { viewport: { value: 'desktop' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    const body = within(canvasElement.ownerDocument.body);
    const pins = within(canvas.getByRole('list', { name: labels.pinned }));
    await userEvent.click(canvas.getByRole('button', { name: labels.edit_pins }));
    await userEvent.click(await body.findByRole('menuitemcheckbox', { name: labels.christmas }));
    await expect(pins.queryByRole('button', { name: labels.christmas })).not.toBeInTheDocument();

    const search = canvas.getByRole('button', { name: labels.search_workspace });
    await userEvent.keyboard('{Meta>}k{/Meta}');
    await userEvent.type(await body.findByRole('combobox'), labels.christmas);
    await userEvent.click(body.getByRole('option', { name: labels.christmas }));
    await expect(await canvas.findByRole('heading', { name: labels.christmas })).toBeVisible();
    await userEvent.click(search);
    await expect(await body.findByRole('combobox')).toHaveValue('');
    await userEvent.keyboard('{Escape}');

    await userEvent.click(await canvas.findByRole('button', { name: labels.organization }));
    await userEvent.click(await body.findByRole('menuitem', { name: labels.settings }));
    await expect(canvas.getByRole('heading', { name: labels.settings })).toBeVisible();
  },
});
