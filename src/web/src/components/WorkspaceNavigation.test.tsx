import { loadMessages as organizationMessages } from '@sundae/app-organizations/locales';
import type { PlannerActions } from '@sundae/app-planner/contracts';
import { loadMessages as plannerMessages } from '@sundae/app-planner/locales';
import { plannerRights } from '@sundae/app-planner/permissions';
import { PlannerWorkspace } from '@sundae/app-planner/ui/web';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { authClient } from '@/libs/AuthClient';
import { setActiveChurchAction } from '@/libs/ChurchActions';
import { installHistoryFallback } from '@/libs/HistoryFallback';
import { useRouter } from '@/libs/I18nNavigation';
import { selectOrganizationAction } from '@/libs/OrganizationActions';
import shellMessages from '@/locales/en.json';
import { ChurchSwitch, useChurchSwitch } from './ChurchSwitch';
import { OrganizationSwitch } from './OrganizationSwitch';

vi.mock(import('@/libs/I18nNavigation'), () => ({ useRouter: vi.fn<typeof useRouter>() }));
vi.mock(import('@/libs/ChurchActions'), () => ({
  setActiveChurchAction: vi.fn<typeof setActiveChurchAction>(),
}));
vi.mock(import('@/libs/OrganizationActions'), () => ({
  selectOrganizationAction: vi.fn<typeof selectOrganizationAction>(),
}));
vi.mock<{ authClient: Pick<typeof authClient, 'useListOrganizations'> }>(
  import('@/libs/AuthClient'),
  () => ({ authClient: { useListOrganizations: vi.fn<typeof authClient.useListOrganizations>() } }),
);

const messages = {
  ...shellMessages,
  ...(await organizationMessages('en')),
  ...(await plannerMessages('en')),
};
const service = {
  id: 'sun',
  name: 'Sunday',
  version: 1,
  venue: '',
  timezone: 'UTC',
  time: '10:00',
};
const button = (name: string) => page.getByRole('button', { name, exact: true });

function SwitchChurch() {
  const switchChurch = useChurchSwitch();
  return (
    <button
      type="button"
      onClick={async () => {
        await switchChurch('south');
      }}
    >
      South
    </button>
  );
}

async function editPlan() {
  const verify = vi
    .fn<PlannerActions['verify']>()
    .mockResolvedValue({ music: true, changed: false });
  await render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <ChurchSwitch organizationRoot="/first" appId="planner">
        <SwitchChurch />
        <OrganizationSwitch organizationId="one" />
        <div data-slot="workspace-content">
          <PlannerWorkspace
            workspaceKey="north"
            churchName="North"
            rights={plannerRights({
              'planner.plans': ['read'],
              'planner.drafts': ['read'],
              'planner.creation': ['write'],
            })}
            view={{ tab: 'upcoming', page: 0 }}
            snapshot={{
              types: [service],
              plans: [],
              timezone: 'UTC',
              hasNext: false,
            }}
            actions={{
              verify,
              change: vi.fn<PlannerActions['change']>(),
              draft: vi.fn<NonNullable<PlannerActions['draft']>>().mockResolvedValue({
                plans: [],
                templates: [],
                source: { kind: 'blank' },
                preview: {
                  fingerprint: 'defaults',
                  items: 0,
                  manual: 0,
                  plan: {
                    id: 'new',
                    version: 0,
                    serviceTypeId: service.id,
                    date: '2030-03-03',
                    timezone: 'UTC',
                    venue: '',
                    title: '',
                    notes: '',
                    scripture: '',
                    theme: '',
                    times: [
                      {
                        id: 'time',
                        kind: 'service',
                        time: service.time,
                        dayOffset: 0,
                        label: '',
                      },
                    ],
                  },
                },
              }),
            }}
            getMemberLink={() => ''}
            onNavigate={vi.fn<() => void>()}
            onRefresh={vi.fn<() => void>()}
            onTemplates={vi.fn<() => void>()}
          />
        </div>
      </ChurchSwitch>
    </NextIntlClientProvider>,
  );
  await button('New plan').click();
  await page.getByText('More details and schedule').click();
  const notes = page.getByRole('textbox', { name: 'Notes' });
  await notes.fill('Private draft');
  return { notes, verify };
}

describe('Dashboard navigation', () => {
  const push = vi.fn<() => void>();
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter, { partial: true }).mockReturnValue({ push });
    vi.mocked(authClient.useListOrganizations, { partial: true, deep: true }).mockReturnValue({
      data: [
        { id: 'one', name: 'First' },
        { id: 'two', name: 'Second' },
      ],
      isPending: false,
    });
    vi.mocked(selectOrganizationAction).mockResolvedValue('/second');
    vi.mocked(setActiveChurchAction).mockResolvedValue('/first/south');
  });

  it.each([
    {
      destination: 'church',
      path: '/first/south',
      select: async () => {
        await button('South').click();
      },
    },
    {
      destination: 'organization',
      path: '/second',
      select: async () => {
        await button('Switch organization — First').click();
        await page.getByRole('menuitemradio', { name: 'Second' }).click();
      },
    },
  ])('guards $destination switching while verification hides a draft', async ({ select, path }) => {
    const { notes, verify } = await editPlan();
    const input = notes.element();
    verify.mockRejectedValue(new Error('Offline'));
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText(messages.Planner.disconnected)).toBeVisible();
    await expect.element(input).not.toBeVisible();
    await select();
    await button('Keep editing').click();
    expect(setActiveChurchAction).not.toHaveBeenCalled();
    expect(selectOrganizationAction).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    await select();
    await button('Discard changes').click();
    await expect.poll(() => push.mock.calls).toStrictEqual([[path]]);
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
  });

  it('restores Back and Forward before discarding without the Navigation API', async ({
    onTestFinished,
  }) => {
    const original = window.location.href;
    const { history } = window;
    const initial = history.state;
    vi.stubGlobal('navigation', null);
    const dispose = installHistoryFallback();
    const route = vi.fn<() => void>();
    window.addEventListener('popstate', route);
    onTestFinished(() => {
      window.removeEventListener('popstate', route);
      dispose();
      vi.unstubAllGlobals();
      history.replaceState(initial, '', original);
    });

    history.pushState(null, '', '#list');
    history.pushState({ router: 'old' }, '', '#plan');
    history.replaceState({ router: 'current' }, '', '#edit');
    history.pushState(null, '', '#next');
    history.back();
    await expect.poll(() => window.location.hash).toBe('#edit');
    route.mockClear();
    const { notes } = await editPlan();
    const { length } = history;
    history.go(-2);
    await button('Keep editing').click();
    await expect.poll(() => window.location.hash).toBe('#edit');
    expect(history.state.router).toBe('current');
    history.forward();
    await button('Keep editing').click();
    await expect.poll(() => window.location.hash).toBe('#edit');
    await expect.element(notes).toHaveValue('Private draft');
    expect(route).not.toHaveBeenCalled();
    history.forward();
    await button('Discard changes').click();
    await expect.poll(() => window.location.hash).toBe('#next');
    expect(route).toHaveBeenCalledOnce();
    expect(history).toHaveLength(length);
    history.go(-3);
    await expect.poll(() => window.location.href).toBe(original);
  });
});
