import { createDbConnection } from '@sundae/libs/db';
import { describe, expect, it } from 'vitest';
import { deleteOrganizationRole, upsertOrganizationRole } from './OrganizationRoleStore';

// The guard runs before the first query, and a pool connects lazily, so a
// connection string pointing nowhere never has to resolve.
const unusableDb = createDbConnection({ connectionString: 'postgresql://nowhere/none' });

describe(upsertOrganizationRole, () => {
  it('refuses to write the owner role', async () => {
    await expect(
      upsertOrganizationRole({
        db: unusableDb,
        organizationId: 'org-1',
        name: 'owner',
        permissions: {},
      }),
    ).rejects.toThrow('Cannot change a built-in role: owner');
  });

  it('refuses to write the admin role', async () => {
    await expect(
      upsertOrganizationRole({
        db: unusableDb,
        organizationId: 'org-1',
        name: 'admin',
        permissions: {},
      }),
    ).rejects.toThrow('Cannot change a built-in role: admin');
  });
});

describe(deleteOrganizationRole, () => {
  it('refuses to delete the configurable member role', async () => {
    await expect(
      deleteOrganizationRole({ db: unusableDb, organizationId: 'org-1', name: 'member' }),
    ).rejects.toThrow('Cannot delete a built-in role: member');
  });
});
