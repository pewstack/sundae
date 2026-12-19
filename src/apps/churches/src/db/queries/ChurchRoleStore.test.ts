import { createDbConnection } from '@sundae/libs/db';
import { describe, expect, it } from 'vitest';
import { deleteChurchRole, upsertChurchRole } from './ChurchRoleStore';

// The guard runs before the first query, and a pool connects lazily, so a
// connection string pointing nowhere never has to resolve.
const unusableDb = createDbConnection({ connectionString: 'postgresql://nowhere/none' });

describe(upsertChurchRole, () => {
  it('refuses to write the admin role', async () => {
    await expect(
      upsertChurchRole({ db: unusableDb, churchId: 'church-1', name: 'admin', permissions: {} }),
    ).rejects.toThrow('Cannot change a built-in church role: admin');
  });
});

describe(deleteChurchRole, () => {
  it('refuses to delete the admin role', async () => {
    await expect(
      deleteChurchRole({ db: unusableDb, churchId: 'church-1', name: 'admin' }),
    ).rejects.toThrow('Cannot delete a built-in church role: admin');
  });

  it('refuses to delete the configurable member role', async () => {
    await expect(
      deleteChurchRole({ db: unusableDb, churchId: 'church-1', name: 'member' }),
    ).rejects.toThrow('Cannot delete a built-in church role: member');
  });
});
