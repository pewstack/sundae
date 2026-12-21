import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { storyMessages } from './messages';
import { usage } from './usage';
import { Workspace } from './Workspace';

const meta = preview.meta({
  title: 'Components/Navigation/Sidebar',
  component: Workspace,
  args: { defaultOpen: true, collapsible: 'icon', checkInsEnabled: true, canEditServices: true },
  argTypes: {
    collapsible: { control: 'inline-radio', options: ['icon', 'offcanvas'] },
  },
  render: (props) => <Workspace key={String(props.defaultOpen)} {...props} />,
  parameters: {
    controls: { include: ['defaultOpen', 'collapsible'] },
    docs: {
      description: {
        component: `Use Sidebar for compact, standalone navigation. The dashboard uses \`WorkspaceShell\` with \`AppNavigation\` in the header.

Wrap Sidebar and SidebarInset in SidebarProvider. Keep SidebarTrigger in the inset so it stays reachable when the menu closes. Use \`isActive\` on the current page and its parent group. The icon rail opens groups in a flyout.

Ctrl+B or ⌘B toggles the sidebar outside text fields. Below 768px, choosing a page or pressing Escape closes the drawer.`,
      },
    },
  },
});

export const Expanded = meta.story({
  parameters: usage(`import {
  Sidebar, SidebarContent, SidebarInset, SidebarProvider, SidebarTrigger,
} from '@sundae/design-system/components/sidebar';

<SidebarProvider>
  <Sidebar aria-label={t('sidebar_navigation')} closeLabel={t('sidebar_close')}>
    <SidebarContent>{t('songs')}</SidebarContent>
  </Sidebar>
  <SidebarInset>
    <SidebarTrigger aria-label={t('sidebar_toggle')} />
    {t('no_songs')}
  </SidebarInset>
</SidebarProvider>;`),
  tags: ['visual'],
});

export const RestrictedSection = meta.story({
  tags: ['!dev', '!autodocs'],
  args: { canEditServices: false },
  globals: { viewport: { value: 'desktop' } },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    await expect(canvas.queryByRole('button', { name: labels.settings })).not.toBeInTheDocument();
    const team = canvas.getByRole('button', { name: labels.team });
    await userEvent.click(team);
    await expect(team).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('heading', { name: labels.team })).toBeVisible();
    const filter = canvas.getByRole('button', { name: labels.filter });
    await expect(filter).toBeVisible();
    await userEvent.click(filter);
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByRole('status')).toHaveTextContent(labels.accepted);
  },
});

export const CrossAppNavigation = meta.story({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'desktop' } },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    await expect(canvas.getByRole('button', { name: labels.settings })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: labels.people }));
    const checkIns = canvas.getByRole('button', { name: labels.check_ins });
    await userEvent.click(checkIns);
    await expect(checkIns).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('heading', { name: labels.check_ins })).toBeVisible();
    await expect(canvas.getByRole('progressbar', { name: labels.checked_in })).toBeVisible();
    await expect(
      canvas.getByRole('button', { name: (name) => name.includes(labels.switch_apps) }),
    ).toHaveTextContent(labels.check_ins);
  },
});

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
    await userEvent.click(canvas.getByRole('button', { name: labels.planning }));
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu', {
      name: labels.planning,
    });
    await expect(within(menu).getByRole('menuitem', { name: labels.order })).toHaveAttribute(
      'aria-current',
      'page',
    );
  },
});
export const Offcanvas = meta.story({
  args: { collapsible: 'offcanvas', defaultOpen: false },
  parameters: {
    docs: {
      description: {
        story:
          'Choose offcanvas when the content needs the entire width. Use the trigger to reveal the menu.',
      },
    },
  },
});
export const KeyboardNavigation = meta.story({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'tablet' } },
  args: { collapsible: 'offcanvas' },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    const trigger = canvas.getByRole('button', { name: labels.sidebar_toggle });
    const people = canvas.getByRole('button', { name: labels.people });
    await userEvent.click(people);
    await expect(people).toHaveAttribute('aria-expanded', 'true');
    await userEvent.tab();
    const directory = canvas.getByRole('button', { name: labels.directory });
    await expect(directory).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(directory).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('searchbox', { name: labels.search })).toBeVisible();
    await userEvent.keyboard('{Control>}b{/Control}');
    await expect(trigger).toHaveFocus();
    await expect(canvas.queryByRole('navigation')).not.toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.getByRole('button', { name: labels.directory })).toHaveAttribute(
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
    const trigger = canvas.getByRole('button', { name: labels.sidebar_toggle });
    await userEvent.click(trigger);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole('dialog', {
      name: labels.sidebar_navigation,
    });
    await expect(within(dialog).getByRole('button', { name: labels.sidebar_close })).toHaveFocus();
  },
});
