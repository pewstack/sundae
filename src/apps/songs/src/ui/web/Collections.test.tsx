import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { SongsActions, SongsNavigation, SongsResult, SongsSnapshot } from '../../contracts';
import messages from '../../locales/en.json';
import { defaultPreferences } from '../../Preferences';
import { createCollection } from '../../Rehearsal';
import { SongsWorkspace } from './Library';

describe(SongsWorkspace, () => {
  it('keeps the original version when a collection turns private during editing', async () => {
    const original = { ...createCollection({ title: 'Sunday', isPublic: true }), version: 1 };
    const snapshot: SongsSnapshot = {
      charts: [],
      arrangements: [],
      pinnedIds: [],
      collections: [original],
      preferences: defaultPreferences,
    };
    const refresh = Promise.withResolvers<SongsResult>();
    const actions = {
      read: vi
        .fn<SongsActions['read']>()
        .mockResolvedValueOnce({
          status: 'ok',
          snapshot,
          grants: { canEditLibrary: true, sharedCollections: 'write' },
        })
        .mockReturnValue(refresh.promise),
      change: vi.fn<SongsActions['change']>().mockResolvedValue({ status: 'conflict' }),
      verify: vi.fn<SongsActions['verify']>().mockResolvedValue({
        grants: { canEditLibrary: true, sharedCollections: 'write' },
        publicCollectionIds: [original.id],
      }),
      verifyChart: vi.fn<SongsActions['verifyChart']>(),
      lookup: vi.fn<SongsActions['lookup']>(),
    };
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <SongsWorkspace
          section="collections"
          actions={actions}
          view={{ collection: original.id }}
          churchName="North"
          storageKey={crypto.randomUUID()}
          onNavigate={vi.fn<SongsNavigation['onNavigate']>()}
        />
      </IntlProvider>,
    );

    await page.getByRole('button', { name: 'Refresh' }).click();
    await page.getByRole('button', { name: 'Edit collection' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Collection name' }).fill('Morning');
    refresh.resolve({
      status: 'ok',
      grants: { canEditLibrary: true, sharedCollections: 'write' },
      snapshot: { ...snapshot, collections: [{ ...original, version: 2, isPublic: false }] },
    });

    await expect.element(page.getByText('Sunday · Private')).toBeInTheDocument();

    await dialog.getByRole('button', { name: 'Save changes' }).click();

    expect(actions.change).toHaveBeenCalledWith(
      { type: 'collection', collection: { ...original, title: 'Morning' } },
      { section: 'collections', collection: original.id },
    );
    await expect.element(dialog.getByText(messages.Songs.conflict)).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Edit collection' }).click();

    await expect.element(dialog.getByRole('radio', { name: 'Private' })).toBeChecked();
  });
});
