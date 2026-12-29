import { loadMessages as loadPlannerMessages } from '@sundae/app-planner/locales';
import { loadMessages as loadSongsMessages } from '@sundae/app-songs/locales';
import { useMessages } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { loadMessages } from '@/locales';
import { PlannerMessages, RootMessages } from './ClientMessages';

vi.mock(import('next-intl/server'), () => ({ getMessages: vi.fn<typeof getMessages>() }));

const locale = 'fr';
const messages = {
  ...(await loadMessages(locale)),
  ...(await loadSongsMessages(locale)),
  ...(await loadPlannerMessages(locale)),
};

function Labels() {
  const { RootLayout, Songs, Planner } = useMessages();
  return (
    <>
      <span>{RootLayout.sign_in_link}</span>
      <span>{Songs.library}</span>
      <input aria-label={Songs.search} />
      <span>{Planner?.unavailable}</span>
    </>
  );
}

async function workspace(enabled?: boolean) {
  const children = await PlannerMessages({ enabled, children: <Labels /> });
  return await RootMessages({ locale, children });
}

describe('Client messages', () => {
  it('omits Planner from the root provider', async () => {
    vi.mocked(getMessages, { partial: true }).mockResolvedValue(messages);
    await render(await RootMessages({ locale, children: <Labels /> }));

    await expect.element(page.getByText(messages.Songs.library)).toBeVisible();
    expect(page.getByText(messages.Planner.unavailable).elements()).toHaveLength(0);
  });

  it('adds Planner without losing the shell or Songs translations', async () => {
    vi.mocked(getMessages, { partial: true }).mockResolvedValue(messages);
    await render(await workspace());

    await expect.element(page.getByText(messages.RootLayout.sign_in_link)).toBeVisible();
    await expect.element(page.getByText(messages.Songs.library)).toBeVisible();
    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();
  });

  it('preserves Songs edits when Planner access changes', async () => {
    vi.mocked(getMessages, { partial: true }).mockResolvedValue(messages);
    const view = await render(await workspace(true));
    const input = page.getByRole('textbox');
    await input.fill('Gloria');
    await view.rerender(await workspace(false));

    expect(page.getByText(messages.Planner.unavailable).elements()).toHaveLength(0);
    await expect.element(input).toHaveValue('Gloria');
  });
});
