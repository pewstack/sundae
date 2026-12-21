import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { storyMessages } from './messages';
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
    docs: {
      description: {
        component: `Use Sidebar to move between sections of a workspace. Keep the [app switcher](?path=/docs/components-navigation-app-switcher--docs) in SidebarHeader and account information in SidebarFooter so the menu can scroll independently. Mark the current destination with a heavier label and a soft tint of the workspace accent in both the expanded menu and the icon rail. The default accent is pine. Compact rows expand to 44px on touch screens.

Wrap Sidebar and SidebarInset in SidebarProvider. Place SidebarTrigger outside the navigation so it stays reachable. Use defaultOpen for the initial desktop state or pass open and onOpenChange to control it. Ctrl+B or ⌘B toggles navigation while focus is inside the layout, outside text entry fields.

Group related pages with SidebarMenuSub and SidebarMenuSubItem. Set isActive on the group that contains the current page so it starts expanded and stays highlighted when closed. The icon rail opens the same pages in a flyout. On mobile, expanding a group keeps the drawer open until you choose a destination.

Use SidebarMenuButton with an icon, a label in a span and a translated tooltip. Set isActive on the current destination. Pass asChild to wrap a single link for routes. Below 768px the menu opens as a focus-trapped drawer. Choosing an item or pressing Escape closes it without changing the desktop preference. See [the routing example](?path=/docs/introduction-getting-started--docs#compose-workspace-navigation) for the full composition.`,
      },
    },
  },
});

export const Expanded = meta.story({
  tags: ['visual'],
});

export const RestrictedSection = meta.story({
  tags: ['!dev', '!autodocs'],
  args: { canEditServices: false },
  globals: { viewport: { value: 'desktop' } },
  parameters: {
    docs: {
      description: {
        story:
          'A team member can view the plan and roster. Service settings require the services.edit permission.',
      },
    },
  },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    await expect(canvas.queryByRole('button', { name: labels.settings })).not.toBeInTheDocument();
    const team = canvas.getByRole('button', { name: labels.team });
    await userEvent.click(team);
    await expect(team).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('button', { name: labels.filter })).toBeVisible();
  },
});

export const CrossAppNavigation = meta.story({
  tags: ['!dev', '!autodocs'],
  globals: { viewport: { value: 'desktop' } },
  parameters: {
    docs: {
      description: {
        story:
          'People hosts a link to Check-ins. Selecting it keeps the People group open and makes Check-ins the active app in the switcher.',
      },
    },
  },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    await expect(canvas.getByRole('button', { name: labels.settings })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: labels.people }));
    const checkIns = canvas.getByRole('button', { name: labels.check_ins });
    await userEvent.click(checkIns);
    await expect(checkIns).toHaveAttribute('aria-current', 'page');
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
    await expect(canvas.getByRole('searchbox')).toBeVisible();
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
