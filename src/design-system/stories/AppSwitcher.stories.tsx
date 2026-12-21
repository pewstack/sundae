import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import { SidebarProvider } from '@sundae/design-system/components/sidebar';
import { Surface } from '@sundae/design-system/components/surface';
import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import { usage } from './usage';
import { WorkspaceSwitcher } from './Workspace';
import { useAppMenu } from './WorkspaceApps';

function AppMenu(props: { compact?: boolean; counterEnabled?: boolean }) {
  const menu = useAppMenu(props);
  return (
    <Surface data-palette={menu.active?.accent} className={props.compact ? 'w-12' : 'w-48'}>
      <SidebarProvider open={!props.compact} className="min-h-0">
        <WorkspaceSwitcher {...menu} />
      </SidebarProvider>
    </Surface>
  );
}

const meta = preview.meta({
  title: 'Components/Navigation/App switcher',
  component: AppSwitcher,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Place AppSwitcher in SidebarHeader and pass the enabled apps with translated names, icons and palettes. The dashboard uses \`AppNavigation\` in the \`WorkspaceShell\` header.

Set \`activeApp\` from the current page and navigate in \`onAppChange\`. Set the surrounding Surface to the active app’s palette so the menu keeps its colors when it opens in a portal.

Use the arrow keys to move through the grid, Enter to switch apps and Escape to close it.`,
      },
    },
  },
});

export const AppGrid = meta.story({
  parameters: usage(`import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import { SidebarHeader, SidebarProvider } from '@sundae/design-system/components/sidebar';
import { Surface } from '@sundae/design-system/components/surface';
import { Building2Icon, MusicIcon } from 'lucide-react';
import { useState } from 'react';

function AppMenu() {
  const [activeApp, setActiveApp] = useState('organizations');
  const apps = [
    { id: 'organizations', name: t('organization'), icon: <Building2Icon />, palette: 'blue' },
    { id: 'songs', name: t('app_songs'), icon: <MusicIcon />, palette: 'rose' },
  ];
  const active = apps.find((app) => app.id === activeApp);

  return (
    <Surface data-palette={active?.palette} className="w-48">
      <SidebarProvider open className="min-h-0">
        <SidebarHeader className="w-full px-1">
          <AppSwitcher
            label={t('switch_apps')}
            apps={apps}
            activeApp={activeApp}
            onAppChange={setActiveApp}
          />
        </SidebarHeader>
      </SidebarProvider>
    </Surface>
  );
}`),
  tags: ['visual'],
  render: () => <AppMenu />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    const trigger = canvas.getByRole('button');
    await userEvent.click(trigger);
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu');
    await waitFor(async () => {
      await expect(menu).toBeVisible();
    });
    await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
    await expect(menu).toHaveAttribute('data-palette', 'blue');
    await expect(within(menu).getByRole('menuitem', { name: labels.organization })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(within(menu).getByRole('menuitem', { name: labels.app_counter })).toHaveAttribute(
      'data-app-palette',
      'pine',
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(trigger).toHaveFocus();
    });
  },
});

export const IconRail = meta.story({
  tags: ['visual', '!dev', '!autodocs'],
  globals: { theme: 'stage', viewport: { value: 'tablet' } },
  render: () => <AppMenu compact />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole('button');
    const originalColor = getComputedStyle(trigger).color;
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    const menu = await body.findByRole('menu');
    await userEvent.keyboard('{ArrowRight}');
    await expect(within(menu).getByRole('menuitem', { name: labels.account })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(within(menu).getByRole('menuitem', { name: labels.app_songs })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(async () => {
      await expect(trigger).toHaveFocus();
    });
    await expect(trigger).toHaveTextContent(labels.app_songs);
    await expect(getComputedStyle(trigger).color).not.toBe(originalColor);
    await userEvent.click(trigger);
    const updatedMenu = await body.findByRole('menu');
    await expect(updatedMenu).toHaveAttribute('data-theme', 'stage');
    await expect(updatedMenu).toHaveAttribute('data-palette', 'rose');
    await expect(
      within(updatedMenu).getByRole('menuitem', { name: labels.app_songs }),
    ).toHaveAttribute('aria-current', 'true');
  },
});

export const MobileGrid = AppGrid.extend({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'mobile' } },
});

export const DisabledApp = meta.story({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'desktop' } },
  render: () => <AppMenu counterEnabled={false} />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    await userEvent.click(canvas.getByRole('button'));
    const menu = within(await within(canvasElement.ownerDocument.body).findByRole('menu'));
    await expect(menu.getAllByRole('menuitem')).toHaveLength(3);
    await expect(
      menu.queryByRole('menuitem', { name: labels.app_counter }),
    ).not.toBeInTheDocument();
    await userEvent.click(menu.getByRole('menuitem', { name: labels.account }));
    await expect(canvas.getByRole('button')).toHaveAttribute('data-palette', 'slate');
  },
});
