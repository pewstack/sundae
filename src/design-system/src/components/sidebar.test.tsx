import { UsersIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import {
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
} from './sidebar';
import { Surface } from './surface';

function Workspace(props: React.ComponentProps<typeof SidebarProvider>) {
  return (
    <Surface data-theme="stage" data-palette="orange">
      <SidebarProvider {...props}>
        <Sidebar aria-label="Workspace" closeLabel="Close navigation">
          <SidebarContent>
            <SidebarMenu>
              {props.children ?? (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive tooltip="People">
                    <a href="#people">
                      <UsersIcon aria-hidden="true" />
                      <span>People</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarContent>
        </Sidebar>
        <SidebarInset id="people">
          <SidebarTrigger aria-label="Toggle navigation" />
          <input aria-label="Search" />
        </SidebarInset>
      </SidebarProvider>
    </Surface>
  );
}

function PeopleMenu() {
  return (
    <SidebarMenuItem>
      <SidebarMenuSub label="People" icon={<UsersIcon aria-hidden="true" />} isActive>
        <SidebarMenuSubItem asChild isActive>
          <a href="#people">Directory</a>
        </SidebarMenuSubItem>
        <SidebarMenuSubItem asChild>
          <a
            href="#check-ins"
            onClick={(event) => {
              event.preventDefault();
            }}
          >
            Check-ins
          </a>
        </SidebarMenuSubItem>
      </SidebarMenuSub>
    </SidebarMenuItem>
  );
}

describe(Sidebar, () => {
  it('keeps the active link named and shows its tooltip on keyboard focus in the rail', async () => {
    await page.viewport(1024, 768);
    await render(<Workspace />);
    const trigger = page.getByRole('button', { name: 'Toggle navigation' });
    const people = page.getByRole('link', { name: 'People' });

    await expect.element(people).toHaveAttribute('aria-current', 'page');

    await trigger.click();

    await expect.element(trigger).toHaveAttribute('aria-expanded', 'false');

    await userEvent.tab({ shift: true });

    await expect.element(people).toHaveFocus();

    const tooltip = page.getByRole('tooltip');

    await expect.element(tooltip).toHaveTextContent('People');

    await userEvent.keyboard('{Control>}b{/Control}');

    await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect.element(people).toHaveFocus();
    await expect.element(people).not.toHaveAttribute('aria-describedby');

    await page.getByRole('textbox').click();
    await userEvent.keyboard('{Control>}b{/Control}');

    await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('waits for the parent to update a controlled sidebar', async () => {
    await page.viewport(1024, 768);
    const changes: boolean[] = [];
    const view = await render(
      <Workspace
        open
        onOpenChange={(next) => {
          changes.push(next);
        }}
      />,
    );
    const nav = page.getByRole('navigation');
    await page.getByRole('button', { name: 'Toggle navigation' }).click();

    expect(changes).toStrictEqual([false]);
    await expect.element(nav).toHaveAttribute('data-state', 'expanded');

    await view.rerender(<Workspace open={false} />);

    await expect.element(nav).toHaveAttribute('data-state', 'collapsed');
  });

  it('traps focus in the Stage drawer and restores it on Escape and selection', async () => {
    await page.viewport(320, 640);
    await render(<Workspace />);
    const trigger = page.getByRole('button', { name: 'Toggle navigation' });
    await trigger.click();
    const drawer = page.getByRole('dialog', { name: 'Workspace' });

    await expect.element(drawer).toHaveAttribute('data-theme', 'stage');
    await expect.element(drawer).toHaveAttribute('data-palette', 'orange');

    const close = page.getByRole('button', { name: 'Close navigation' });

    await expect.element(close).toHaveFocus();

    await userEvent.tab({ shift: true });
    const people = page.getByRole('link', { name: 'People' });

    await expect.element(people).toHaveFocus();
    await expect.element(people).not.toHaveAttribute('aria-describedby');

    await userEvent.keyboard('{Escape}');

    await expect.element(trigger).toHaveFocus();

    await trigger.click();
    await people.click();

    await expect.element(trigger).toHaveFocus();
    await expect.element(drawer).not.toBeInTheDocument();
  });

  it('keeps the desktop preference and resets the drawer when crossing the breakpoint', async () => {
    await page.viewport(768, 720);
    await render(<Workspace defaultOpen={false} />);
    const nav = page.getByRole('navigation');

    await expect.element(nav).toHaveAttribute('data-state', 'collapsed');

    await page.viewport(767, 720);
    const trigger = page.getByRole('button', { name: 'Toggle navigation' });

    await expect.element(trigger).toHaveAttribute('aria-haspopup', 'dialog');

    await trigger.click();

    await expect.element(nav).toHaveAttribute('data-state', 'expanded');

    await page.viewport(768, 720);

    await expect.element(nav).toHaveAttribute('data-state', 'collapsed');

    await page.viewport(320, 640);

    await expect.element(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  });
});

describe(SidebarMenuSub, () => {
  it('reveals the current link and toggles its group independently', async () => {
    await page.viewport(1024, 768);
    await render(
      <Workspace>
        <PeopleMenu />
      </Workspace>,
    );
    const people = page.getByRole('button', { name: 'People' });
    const directory = page.getByRole('link', { name: 'Directory' });

    await expect.element(people).toHaveAttribute('aria-expanded', 'true');
    await expect.element(people).not.toHaveAttribute('aria-current');
    await expect.element(directory).toHaveAttribute('aria-current', 'page');

    await people.click();

    await expect.element(directory).not.toBeInTheDocument();

    await userEvent.keyboard('{Enter}');
    await userEvent.tab();

    await expect.element(directory).toHaveFocus();

    await userEvent.keyboard('{Control>}b{/Control}');

    await expect.element(page.getByRole('button', { name: 'Toggle navigation' })).toHaveFocus();
  });

  it('navigates the rail flyout by keyboard and restores focus on Escape', async () => {
    await page.viewport(1024, 768);
    await render(
      <Workspace defaultOpen={false}>
        <PeopleMenu />
      </Workspace>,
    );
    const people = page.getByRole('button', { name: 'People' });
    await userEvent.tab();

    await expect.element(people).toHaveFocus();

    await userEvent.keyboard('{ArrowDown}');
    const menu = page.getByRole('menu', { name: 'People' });

    await expect.element(menu).toHaveAttribute('data-theme', 'stage');

    const directory = menu.getByRole('menuitem', { name: 'Directory' });

    await expect.element(directory).toHaveAttribute('aria-current', 'page');
    await expect.element(directory).toHaveFocus();

    await userEvent.keyboard('{ArrowDown}');
    const checkIns = menu.getByRole('menuitem', { name: 'Check-ins' });

    await expect.element(checkIns).toHaveFocus();
    await expect.element(checkIns).toHaveAttribute('href', '#check-ins');

    await userEvent.keyboard('{Escape}');

    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(people).toHaveFocus();

    await people.click();
    await checkIns.click();

    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(page.getByRole('navigation')).toHaveAttribute('data-state', 'collapsed');
  });

  it('keeps the drawer open for toggles and closes it on client-side navigation', async () => {
    await page.viewport(320, 640);
    await render(
      <Workspace defaultOpen={false}>
        <PeopleMenu />
      </Workspace>,
    );
    const trigger = page.getByRole('button', { name: 'Toggle navigation' });
    await trigger.click();
    const people = page.getByRole('button', { name: 'People' });
    await people.click();

    await expect.element(people).toHaveAttribute('aria-expanded', 'false');

    await people.click();
    await page.getByRole('link', { name: 'Check-ins' }).click();

    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  });
});
