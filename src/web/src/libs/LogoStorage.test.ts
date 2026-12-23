import { churchLogoKey } from '@sundae/app-churches/storage';
import { organizationLogoKey } from '@sundae/app-organizations/storage';
import { describe, expect, it } from 'vitest';
import { storeLogo } from './LogoStorage';

const buildKey = (name: string) => organizationLogoKey({ organizationId: 'org-1', name });

describe(storeLogo, () => {
  it('records no logo when the form holds none', async () => {
    await expect(storeLogo({ buildKey, value: null })).resolves.toStrictEqual({ key: null });
  });

  it('keeps the key of a logo nobody changed', async () => {
    const key = buildKey('abc123.webp');

    await expect(storeLogo({ buildKey, value: key })).resolves.toStrictEqual({ key });
  });

  it('refuses a key belonging to another organization', async () => {
    const key = organizationLogoKey({ organizationId: 'org-2', name: 'abc123.webp' });

    await expect(storeLogo({ buildKey, value: key })).rejects.toThrow('another owner');
  });

  it('refuses a key that owns its name but nests it under a church', async () => {
    const key = churchLogoKey({
      organizationId: 'org-1',
      churchId: 'church-1',
      name: 'abc123.webp',
    });

    await expect(storeLogo({ buildKey, value: key })).rejects.toThrow('another owner');
  });

  it('reports a picture it cannot store rather than storing one it cannot read', async () => {
    await expect(
      storeLogo({ buildKey, value: 'data:text/html;base64,PHNjcmlwdD4=' }),
    ).resolves.toStrictEqual({ error: 'LOGO_UNSUPPORTED' });
  });
});
