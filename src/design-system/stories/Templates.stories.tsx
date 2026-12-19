import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import { PlannerSettings, ServicePlanner } from './Planner';

const meta = preview.meta({
  title: 'Templates/Service planner',
  tags: ['fictional'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `The workspace keeps service details on one line when space permits. All eleven items start expanded. Select a song to cue it in the player, or open Stage mode from either end of the page. Use Songs for the full list and the sidebar for service settings.`,
      },
    },
  },
});

export const Overview = meta.story({
  render: ServicePlanner,
  tags: ['workspace', 'screenshot'],
});

export const CompactDesktop = meta.story({
  tags: ['workspace'],
  globals: { viewport: { value: 'laptop' } },
  render: ServicePlanner,
  async play({ canvas, canvasElement, globals, userEvent }) {
    const labels = storyMessages(globals.locale).Stories;
    const rows = canvasElement.querySelectorAll('[data-slot="timeline-item"]');
    await expect(rows).toHaveLength(11);
    const title = canvas.getByRole('heading', { name: labels.service }).getBoundingClientRect();
    const date = canvas.getByText(labels.date_label).getBoundingClientRect();
    await expect(date.top).toBeLessThan(title.bottom);
    const player = canvas.getByRole('status');
    await expect(canvas.getByText(labels.postlude).getBoundingClientRect().bottom).toBeLessThan(
      player.getBoundingClientRect().top,
    );
    await userEvent.click(canvas.getByText(labels.peace));
    await expect(player).toHaveTextContent(labels.peace);
    await expect(canvas.getByRole('button', { name: labels.next_song })).toBeDisabled();
    await userEvent.click(canvas.getByRole('button', { name: labels.stage_player }));
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole('dialog', { name: labels.stage });
    await expect(within(dialog).getByRole('status')).toHaveTextContent(labels.peace);
    await userEvent.keyboard('{Escape}');
  },
});

export const Settings = meta.story({ render: PlannerSettings });

export const ChangingSongs = meta.story({
  tags: ['workspace'],
  render: ServicePlanner,
  parameters: {
    docs: {
      description: {
        story:
          'Open Stage mode and move to the next song. When you exit, the player should keep the selected song and return focus to Stage mode.',
      },
    },
  },
  async play({ canvas, canvasElement, globals, userEvent }) {
    const labels = storyMessages(globals.locale).Stories;
    const trigger = canvas.getByRole('button', { name: labels.stage });
    await userEvent.click(trigger);
    const page = within(canvasElement.ownerDocument.body);
    const dialog = await page.findByRole('dialog', { name: labels.stage });
    await expect(dialog).toHaveStyle({ colorScheme: 'dark' });
    await userEvent.click(within(dialog).getByRole('button', { name: labels.next_song }));
    await expect(within(dialog).getByText(labels.river)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(trigger).toHaveFocus();
    });
    await expect(canvas.getByRole('status')).toHaveTextContent(labels.river);
  },
});

export const FrenchOnStage = meta.story({
  tags: ['workspace', 'visual'],
  render: ServicePlanner,
  globals: { locale: 'fr', theme: 'stage', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages('fr').Stories;
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: labels.all_apps }));
    await userEvent.click(await body.findByRole('menuitem', { name: labels.app_songs }));
    const table = canvas.getByRole('table', { name: labels.songs });
    await expect(table).toHaveStyle({ colorScheme: 'dark' });
    await userEvent.click(canvas.getByRole('button', { name: labels.sidebar_toggle }));
    const drawer = await body.findByRole('dialog', { name: labels.sidebar_navigation });
    await userEvent.click(within(drawer).getByRole('button', { name: labels.service }));
    await expect(canvas.getByRole('heading', { name: labels.service })).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});
