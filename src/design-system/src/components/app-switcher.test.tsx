import { CalendarDaysIcon, ClipboardCheckIcon, ContactRoundIcon, MusicIcon } from 'lucide-react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { AppNavigation, AppSwitcher } from './app-switcher';
import { Sidebar, SidebarHeader, SidebarProvider, SidebarTrigger } from './sidebar';
import { Surface } from './surface';

const apps = [
  { id: 'services', name: 'Services', icon: <CalendarDaysIcon /> },
  { id: 'people', name: 'People', icon: <ContactRoundIcon /> },
  { id: 'songs', name: 'Songs', icon: <MusicIcon /> },
  { id: 'checkins', name: 'Check-ins', icon: <ClipboardCheckIcon /> },
];

function Workspace(props: { defaultOpen?: boolean; apps?: typeof apps }) {
  const [active, setActive] = useState('services');
  return (
    <Surface data-theme="stage">
      <SidebarProvider defaultOpen={props.defaultOpen}>
        <Sidebar aria-label="Workspace" closeLabel="Close navigation">
          <SidebarHeader className="px-1">
            <AppSwitcher
              label="Switch apps"
              apps={props.apps ?? apps}
              activeApp={active}
              onAppChange={setActive}
            />
          </SidebarHeader>
        </Sidebar>
        <SidebarTrigger aria-label="Toggle navigation" />
      </SidebarProvider>
    </Surface>
  );
}

describe(AppSwitcher, () => {
  it('marks the app selected by keyboard', async () => {
    await page.viewport(1024, 768);
    await render(<Workspace />);
    const trigger = page.getByRole('button', { name: /Switch apps/u });
    await userEvent.tab();
    await expect.element(trigger).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    const menu = page.getByRole('menu');
    const services = menu.getByRole('menuitem', { name: 'Services' });
    await expect.element(services).toHaveFocus();
    await expect.element(services).toHaveAttribute('aria-current', 'true');
    await userEvent.keyboard('{ArrowRight}');
    const people = menu.getByRole('menuitem', { name: 'People' });
    await expect.element(people).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(menu.getByRole('menuitem', { name: 'Check-ins' })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{Enter}');
    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
    await expect.element(trigger).toHaveAccessibleName(/People/u);
    await trigger.click();
    await expect.element(people).toHaveAttribute('aria-current', 'true');
    await expect.element(services).not.toHaveAttribute('aria-current');
  });

  it('keeps focus in the same column in a larger grid', async () => {
    await page.viewport(1024, 768);
    const calendar = { id: 'calendar', name: 'Calendar', icon: <CalendarDaysIcon /> };
    await render(<Workspace apps={[...apps, calendar]} />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(page.getByRole('menuitem', { name: 'Services' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');
    await expect.element(page.getByRole('menuitem', { name: 'Calendar' })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    await expect.element(page.getByRole('menuitem', { name: 'Check-ins' })).toHaveFocus();
  });

  it('returns focus to the icon rail without switching apps on Escape', async () => {
    await page.viewport(768, 720);
    await render(<Workspace defaultOpen={false} />);
    const trigger = page.getByRole('button', { name: /Switch apps/u });
    await userEvent.tab();
    await expect.element(page.getByRole('tooltip')).toHaveTextContent('Switch apps');
    await userEvent.keyboard('{Enter}');
    const menu = page.getByRole('menu');
    await expect.element(menu).toHaveAttribute('data-theme', 'stage');
    await userEvent.keyboard('s');
    await expect.element(menu.getByRole('menuitem', { name: 'Songs' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect.element(trigger).toHaveFocus();
    await expect.element(trigger).toHaveAccessibleName(/Services/u);
    await expect.element(page.getByRole('navigation')).toHaveAttribute('data-state', 'collapsed');
  });

  it('keeps the drawer open on Escape and closes it after switching apps', async () => {
    await page.viewport(320, 640);
    await render(<Workspace defaultOpen={false} />);
    const toggle = page.getByRole('button', { name: 'Toggle navigation' });
    await toggle.click();
    const trigger = page.getByRole('button', { name: /Switch apps/u });
    await trigger.click();
    await expect.element(page.getByRole('menu')).toHaveAttribute('data-side', 'bottom');
    await userEvent.keyboard('{Escape}');
    await expect.element(trigger).toHaveFocus();
    await trigger.click();
    await page.getByRole('menuitem', { name: 'People' }).click();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(toggle).toHaveFocus();
    await toggle.click();
    await expect.element(trigger).toHaveAccessibleName(/People/u);
  });
});

function HeaderNavigation() {
  const [active, setActive] = useState('services');
  return (
    <AppNavigation
      label="All apps"
      apps={apps}
      shortcuts={['services', 'unavailable', 'people']}
      activeApp={active}
      onAppChange={setActive}
    />
  );
}

describe(AppNavigation, () => {
  it('keeps shortcuts and the keyboard app grid in sync', async () => {
    await page.viewport(1280, 720);
    await render(<HeaderNavigation />);
    const people = page.getByRole('button', { name: 'People' });
    const launcher = page.getByRole('button', { name: 'All apps' });
    await expect.element(page.getByRole('button', { name: 'Songs' })).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'unavailable' })).not.toBeInTheDocument();
    await people.click();
    await expect.element(people).toHaveAttribute('aria-current', 'page');
    await launcher.click();
    await expect
      .element(page.getByRole('menuitem', { name: 'People' }))
      .toHaveAttribute('aria-current', 'true');
    await userEvent.keyboard('{Home}{Enter}');
    await expect.element(launcher).toHaveFocus();
    await expect
      .element(page.getByRole('button', { name: 'Services' }))
      .toHaveAttribute('aria-current', 'page');
    await expect.element(people).not.toHaveAttribute('aria-current');
  });
});
