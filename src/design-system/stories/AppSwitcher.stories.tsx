import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import { usage } from './usage';
import { Workspace } from './Workspace';

const meta = preview.meta({
  title: 'Components/Navigation/App switcher',
  component: AppSwitcher,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Place AppSwitcher in SidebarHeader for a compact, standalone app menu. The dashboard uses \`AppNavigation\` in the \`WorkspaceShell\` header.

Pass enabled apps with translated names, icons and palettes. Set \`activeApp\` from the current page and apply its \`appearance.accent\` to the surrounding Surface. Navigate in \`onAppChange\`.

Use the arrow keys to move through the grid, Enter to switch apps and Escape to close it.`,
      },
    },
  },
});

export const AppGrid = meta.story({
  parameters: usage(`import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import { SidebarHeader, SidebarProvider } from '@sundae/design-system/components/sidebar';
import { MusicIcon, SettingsIcon } from 'lucide-react';
import { useState } from 'react';

function AppMenu() {
  const [activeApp, setActiveApp] = useState('songs');
  return (
    <SidebarProvider>
      <SidebarHeader>
        <AppSwitcher
          label={t('switch_apps')}
          activeApp={activeApp}
          onAppChange={setActiveApp}
          apps={[
            { id: 'songs', name: t('songs'), icon: <MusicIcon />, palette: 'rose' },
            { id: 'organization', name: t('settings'), icon: <SettingsIcon />, palette: 'blue' },
          ]}
        />
      </SidebarHeader>
    </SidebarProvider>
  );
}`),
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
    await expect(canvas.getByRole('heading', { name: labels.directory })).toBeVisible();
    await expect(canvas.getByRole('searchbox', { name: labels.search })).toBeVisible();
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
  render: () => <Workspace defaultOpen collapsible="icon" checkInsEnabled={false} />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    await userEvent.click(canvas.getByRole('button', { name: labels.people }));
    await expect(canvas.getByRole('searchbox', { name: labels.search })).toBeVisible();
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
