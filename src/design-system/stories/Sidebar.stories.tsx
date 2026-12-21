import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import { usage } from './usage';
import { Workspace } from './Workspace';

const meta = preview.meta({
  title: 'Components/Navigation/Sidebar',
  component: Workspace,
  args: { defaultOpen: true, collapsible: 'icon', counterEnabled: true, canViewUsers: true },
  argTypes: {
    collapsible: { control: 'inline-radio', options: ['icon', 'offcanvas'] },
  },
  render: (props) => <Workspace key={String(props.defaultOpen)} {...props} />,
  parameters: {
    controls: { include: ['defaultOpen', 'collapsible'] },
    docs: {
      description: {
        component: `Use Sidebar for compact, standalone navigation. The dashboard uses \`WorkspaceShell\` with \`AppNavigation\` in the header.

Wrap Sidebar and SidebarInset in SidebarProvider. Keep SidebarTrigger in the inset so it stays reachable when the menu closes. Use \`isActive\` on the current page and its parent group.

Ctrl+B or ⌘B toggles the sidebar outside text fields. Below 768px, choosing a page or pressing Escape closes the drawer.`,
      },
    },
  },
});

export const Expanded = meta.story({
  parameters: usage(`import {
  Sidebar, SidebarContent, SidebarInset, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarProvider, SidebarTrigger,
} from '@sundae/design-system/components/sidebar';
import { MusicIcon } from 'lucide-react';

<SidebarProvider className="min-h-0">
  <Sidebar aria-label={t('sidebar_navigation')} closeLabel={t('sidebar_close')}>
    <SidebarContent>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton isActive tooltip={t('app_songs')} asChild>
            <a href="/songs">
              <MusicIcon aria-hidden="true" />
              <span>{t('app_songs')}</span>
            </a>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarContent>
  </Sidebar>
  <SidebarInset>
    <SidebarTrigger aria-label={t('sidebar_toggle')} />
    <h1>{t('app_songs')}</h1>
  </SidebarInset>
</SidebarProvider>;`),
  tags: ['visual'],
});

export const RestrictedSection = meta.story({
  tags: ['!dev', '!autodocs'],
  args: { canViewUsers: false },
  globals: { viewport: { value: 'desktop' } },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    await expect(canvas.queryByRole('button', { name: labels.app_users })).not.toBeInTheDocument();
    const churches = canvas.getByRole('button', { name: labels.app_churches });
    await userEvent.click(churches);
    await expect(churches).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('heading', { name: labels.app_churches })).toBeVisible();
    const switcher = canvas.getByRole('button', {
      name: (name) => name.includes(labels.switch_apps),
    });
    await expect(switcher).toHaveTextContent(labels.organization);
    await expect(switcher).toHaveAttribute('data-palette', 'blue');
  },
});

export const CrossAppNavigation = meta.story({
  tags: ['!dev', '!autodocs'],
  args: { counterEnabled: false },
  globals: { viewport: { value: 'desktop' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    await expect(
      canvas.queryByRole('button', { name: labels.app_counter }),
    ).not.toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: labels.app_users })).toBeVisible();
    const songs = canvas.getByRole('button', { name: labels.app_songs });
    await userEvent.click(songs);
    await expect(songs).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('heading', { name: labels.app_songs })).toBeVisible();
    const switcher = canvas.getByRole('button', {
      name: (name) => name.includes(labels.switch_apps),
    });
    await expect(switcher).toHaveTextContent(labels.app_songs);
    await userEvent.click(switcher);
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu');
    await expect(menu).toHaveAttribute('data-palette', 'rose');
    await expect(
      within(menu).queryByRole('menuitem', { name: labels.app_counter }),
    ).not.toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('menuitem', { name: labels.account }));
    await expect(canvas.getByRole('button', { name: labels.account })).toHaveAttribute(
      'aria-current',
      'page',
    );
  },
});

/** Choose Organization on the icon rail to open its sections in a flyout. */
export const IconRail = meta.story({
  tags: ['visual'],
  args: { defaultOpen: false },
  globals: { theme: 'stage', viewport: { value: 'tablet' } },
});

export const SubpageDropdown = meta.story({
  tags: ['!dev', '!autodocs'],
  args: { defaultOpen: false },
  globals: { viewport: { value: 'tablet' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    await userEvent.click(canvas.getByRole('button', { name: labels.organization }));
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu', {
      name: labels.organization,
    });
    await expect(within(menu).getByRole('menuitem', { name: labels.general })).toHaveAttribute(
      'aria-current',
      'page',
    );
  },
});

/** Offcanvas hides the whole sidebar. Use the trigger to bring it back. */
export const Offcanvas = meta.story({
  args: { collapsible: 'offcanvas', defaultOpen: false },
});

export const KeyboardNavigation = meta.story({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'tablet' } },
  args: { collapsible: 'offcanvas' },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    const trigger = canvas.getByRole('button', { name: labels.sidebar_toggle });
    const organization = canvas.getByRole('button', { name: labels.organization });
    await userEvent.click(organization);
    await expect(organization).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{Enter}');
    await expect(organization).toHaveAttribute('aria-expanded', 'true');
    await userEvent.tab();
    await expect(canvas.getByRole('button', { name: labels.general })).toHaveFocus();
    await userEvent.tab();
    const churches = canvas.getByRole('button', { name: labels.app_churches });
    await expect(churches).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(churches).toHaveAttribute('aria-current', 'page');
    await userEvent.keyboard('{Control>}b{/Control}');
    await expect(trigger).toHaveFocus();
    await expect(canvas.queryByRole('navigation')).not.toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.getByRole('button', { name: labels.app_churches })).toHaveAttribute(
      'aria-current',
      'page',
    );
  },
});

export const MobileDrawer = meta.story({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole('button', { name: labels.sidebar_toggle });
    await userEvent.click(trigger);
    const dialog = await body.findByRole('dialog', { name: labels.sidebar_navigation });
    await expect(within(dialog).getByRole('button', { name: labels.sidebar_close })).toHaveFocus();
    const switcher = within(dialog).getByRole('button', {
      name: (name) => name.includes(labels.switch_apps),
    });
    await userEvent.click(switcher);
    const menu = await body.findByRole('menu');
    await expect(menu).toHaveAttribute('data-side', 'bottom');
    await userEvent.click(within(menu).getByRole('menuitem', { name: labels.app_counter }));
    await waitFor(async () => {
      await expect(trigger).toHaveFocus();
    });
    await expect(body.queryByRole('dialog')).not.toBeInTheDocument();
    await expect(canvas.getByRole('heading', { name: labels.app_counter })).toBeVisible();
  },
});
