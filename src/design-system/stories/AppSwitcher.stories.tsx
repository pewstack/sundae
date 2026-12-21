import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import { Workspace } from './Workspace';

const meta = preview.meta({
  title: 'Components/Navigation/App switcher',
  component: AppSwitcher,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Place AppSwitcher in SidebarHeader to keep it above the scrolling navigation. Pass the enabled apps with localized names and icons. Derive activeApp from the current route and navigate in onAppChange. See [the routing example](?path=/docs/introduction-getting-started--docs#compose-workspace-navigation).

Give each app a [palette](?path=/story/foundations-first-light--app-palettes) in its definition using \`appearance.accent\`. Pass the palette name to its switcher entry and apply the active palette to the surrounding Surface. Use SVGs that inherit currentColor for the app icon, brand and compactBrand. Stage uses a lighter tint for contrast.

Use the arrow keys to move between apps, Enter to select one or Escape to return to the launcher. In the mobile drawer, the grid opens below the button and selecting an app closes the drawer.`,
      },
    },
  },
});

export const AppGrid = meta.story({
  tags: ['visual'],
  render: () => <Workspace defaultOpen collapsible="icon" />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    const body = within(canvasElement.ownerDocument.body);
    if (!canvas.queryByRole('navigation')) {
      await userEvent.click(canvas.getByRole('button', { name: labels.sidebar_toggle }));
    }
    const trigger = await body.findByRole('button', {
      name: (name) => name.includes(labels.switch_apps),
    });
    await userEvent.click(trigger);
    const menu = await body.findByRole('menu');
    await waitFor(async () => {
      await expect(menu).toBeVisible();
    });
    await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
    await expect(menu).toHaveAttribute('data-palette', 'green');
    await expect(within(menu).getByRole('menuitem', { name: labels.services })).toHaveAttribute(
      'aria-current',
      'true',
    );
  },
});

export const IconRail = meta.story({
  tags: ['visual'],
  globals: { theme: 'stage', viewport: { value: 'tablet' } },
  render: () => <Workspace defaultOpen={false} collapsible="icon" />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    const trigger = canvas.getByRole('button', {
      name: (name) => name.includes(labels.switch_apps),
    });
    const servicesColor = getComputedStyle(trigger).color;
    await userEvent.click(trigger);
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu');
    await userEvent.click(within(menu).getByRole('menuitem', { name: labels.people }));
    await expect(trigger).toHaveTextContent(labels.people);
    await expect(getComputedStyle(trigger).color).not.toBe(servicesColor);
    await expect(canvas.getByRole('searchbox')).toBeVisible();
    await userEvent.click(trigger);
    const updatedMenu = await within(canvasElement.ownerDocument.body).findByRole('menu');
    await expect(updatedMenu).toHaveAttribute('data-theme', 'stage');
    await expect(updatedMenu).toHaveAttribute('data-palette', 'orange');
    await expect(
      within(updatedMenu).getByRole('menuitem', { name: labels.people }),
    ).toHaveAttribute('aria-current', 'true');
  },
});

export const MobileDrawer = AppGrid.extend({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'mobile' } },
});

export const DisabledApp = meta.story({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'desktop' } },
  parameters: {
    docs: {
      description: {
        story:
          'This church has switched off Check-ins. People opens the directory directly, and the switcher lists the three remaining apps.',
      },
    },
  },
  render: () => <Workspace defaultOpen collapsible="icon" checkInsEnabled={false} />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    await userEvent.click(canvas.getByRole('button', { name: labels.people }));
    await expect(canvas.getByRole('searchbox')).toBeVisible();
    await expect(canvas.queryByRole('button', { name: labels.check_ins })).not.toBeInTheDocument();
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.includes(labels.switch_apps) }),
    );
    const menu = within(await within(canvasElement.ownerDocument.body).findByRole('menu'));
    await expect(menu.getAllByRole('menuitem')).toHaveLength(3);
    await expect(menu.queryByRole('menuitem', { name: labels.check_ins })).not.toBeInTheDocument();
    await expect(menu.getByRole('menuitem', { name: labels.people })).toHaveAttribute(
      'aria-current',
      'true',
    );
  },
});
