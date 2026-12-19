import { createDbConnection } from '@sundae/libs/db';
import type { AppDefinition } from '@sundae/libs/registry';
import { createAppCatalog } from '@sundae/libs/registry';
import { describe, expect, it } from 'vitest';
import { setChurchApp } from './ChurchAppStore';

const songs = {
  id: 'songs',
  nameTransKey: 'Songs.name',
  descriptionTransKey: 'Songs.description',
} satisfies AppDefinition;

const users = { ...songs, id: 'users', required: true };
const catalog = createAppCatalog({ installed: [users, songs] });

// Both guards run before the first query, and a pool connects lazily, so a
// connection string pointing nowhere never has to resolve.
const unusableDb = createDbConnection({ connectionString: 'postgresql://nowhere/none' });

describe(setChurchApp, () => {
  it('refuses an app the deployment does not offer', async () => {
    await expect(
      setChurchApp({
        db: unusableDb,
        catalog,
        churchId: 'church-1',
        appId: 'publishing',
        enabled: true,
      }),
    ).rejects.toThrow('This deployment does not offer: publishing');
  });

  it('refuses to switch a required app off', async () => {
    await expect(
      setChurchApp({
        db: unusableDb,
        catalog,
        churchId: 'church-1',
        appId: 'users',
        enabled: false,
      }),
    ).rejects.toThrow('Cannot switch a required app: users');
  });

  it('refuses to switch a required app on', async () => {
    await expect(
      setChurchApp({
        db: unusableDb,
        catalog,
        churchId: 'church-1',
        appId: 'users',
        enabled: true,
      }),
    ).rejects.toThrow('Cannot switch a required app: users');
  });
});
