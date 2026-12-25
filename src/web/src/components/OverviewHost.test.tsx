import type { Overview, OverviewActions } from '@sundae/app-planner/contracts';
import { loadMessages } from '@sundae/app-planner/locales';
import { plannerRights } from '@sundae/app-planner/permissions';
import { NextIntlClientProvider } from 'next-intl';
import { usePathname, useRouter } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { OverviewHost } from './OverviewHost';

vi.mock(import('next/navigation'), () => ({
  useRouter: vi.fn<typeof useRouter>(),
  usePathname: vi.fn<typeof usePathname>(),
}));

const messages = await loadMessages('en');
const plan = {
  id: 'morning',
  date: '2030-03-03',
  title: 'Sunday worship',
  service: 'Sunday',
  serviceTypeId: 'sun',
  cancelled: false,
  timezone: 'UTC',
  theme: '',
  scripture: '',
  music: [],
  services: [{ serviceId: 'start', time: '10:00', reading: '', songs: 0, keyed: 0, missing: 0 }],
};
const overview: Overview = {
  period: { from: plan.date, to: '2030-03-31' },
  compare: false,
  types: [{ id: 'sun', version: 1, name: 'Sunday', venue: 'Hall', timezone: 'UTC', time: '10:00' }],
  plans: [{ ...plan, draft: { version: 1, roleIndexes: [0] } }],
  columns: [plan],
  team: {
    roles: [{ name: 'Sound', time: '10:00', serviceTypeId: 'sun' }],
    people: [{ userId: 'grace', name: 'Grace', dates: [], assigned: 0, pending: 0, accepted: 0 }],
  },
};

async function reviewRotation(batch: OverviewActions['batch']) {
  const refresh = vi.fn<() => void>();
  vi.mocked(useRouter, { partial: true }).mockReturnValue({ refresh });
  vi.mocked(usePathname).mockReturnValue('/acme/north/planner/overview');
  const actions = {
    batch,
    copy: vi.fn<OverviewActions['copy']>(),
    choices: vi.fn<OverviewActions['choices']>(),
    sources: vi.fn<OverviewActions['sources']>(),
  };
  const host = () => (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <OverviewHost
        rights={plannerRights({
          'planner.plans': ['read'],
          'planner.drafts': ['read'],
          'planner.scheduling': ['read', 'write'],
        })}
        churchName="North"
        workspaceKey="north"
        overview={overview}
        actions={{ ...actions }}
        saveFilters={async () => await Promise.resolve(null)}
      />
    </NextIntlClientProvider>
  );
  const view = await render(host());
  await page.getByText('Volunteers without assignments · 1').click();
  await expect.element(page.getByText('Grace')).toBeVisible();
  await page.getByRole('table').getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Rotate volunteers' }).click();
  await page.getByRole('checkbox', { name: 'Grace' }).click();
  refresh.mockClear();
  await page.getByRole('button', { name: 'Review dates' }).click();
  return {
    refresh,
    update: async () => {
      await view.rerender(host());
    },
  };
}

async function expectDenied() {
  await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
  expect(document.body.textContent).not.toMatch(
    /Grace|Volunteers without assignments|Availability conflict|Overlapping assignment/u,
  );
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBeTruthy();
}

describe(OverviewHost, () => {
  it('clears the roster when rotation review is denied', async () => {
    const batch = vi.fn<OverviewActions['batch']>().mockResolvedValue('unavailable');
    const { refresh } = await reviewRotation(batch);
    await expectDenied();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('clears the roster and reviewed conflicts when assignment is denied', async () => {
    const assignment = Promise.withResolvers<'unavailable'>();
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({
        fingerprint: 'review',
        dates: [
          {
            date: overview.period.from,
            userId: 'grace',
            warnings: { overlap: true, unavailable: true },
          },
        ],
      })
      .mockReturnValueOnce(assignment.promise);
    const { refresh, update } = await reviewRotation(batch);
    await expect.element(page.getByText('Availability conflict')).toBeVisible();
    await expect.element(page.getByText('Overlapping assignment')).toBeVisible();
    await page.getByRole('button', { name: 'Assign volunteers' }).click();
    await update();
    assignment.resolve('unavailable');
    await expectDenied();
    expect(refresh).toHaveBeenCalledOnce();
  });
});
