import { deliverNotifications, scheduleNotifications } from '@sundae/app-planner/queries';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Env } from '@/libs/Env';
import { POST } from './route';

vi.mock(import('@sundae/app-planner/queries'));
vi.mock(import('@/libs/AppRuntime'));
vi.mock(import('@/libs/Env'), async (original) => {
  const { Env: env } = await original();
  return { Env: { ...env, PLANNER_JOB_SECRET: 'local-notification-test-credential' } };
});

async function invoke(token: string) {
  return await POST(
    new Request('https://example.org/api/planner/notifications', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    }),
  );
}

describe('Planner notification job', () => {
  beforeEach(() => vi.clearAllMocks());

  it('refuses missing and incorrect credentials without touching the queue', async () => {
    const missing = await invoke('');
    const invalid = await invoke('x'.repeat(Env.PLANNER_JOB_SECRET?.length ?? 0));

    expect(missing.status).toBe(404);
    expect(invalid.status).toBe(404);
    expect(scheduleNotifications).not.toHaveBeenCalled();
    expect(deliverNotifications).not.toHaveBeenCalled();
  });

  it('generates due notices before returning only aggregate delivery counts', async () => {
    vi.mocked(deliverNotifications).mockResolvedValueOnce({ sent: 2, retry: 1 });
    const response = await invoke(Env.PLANNER_JOB_SECRET ?? '');

    expect(response.status).toBe(200);
    expect(scheduleNotifications).toHaveBeenCalledBefore(vi.mocked(deliverNotifications));
    await expect(response.json()).resolves.toStrictEqual({ sent: 2, retry: 1 });
  });
});
