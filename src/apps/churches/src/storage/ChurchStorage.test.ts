import { parseObjectKey } from '@sundae/libs/storage/keys';
import { describe, expect, it } from 'vitest';
import { churchLogoKey } from './ChurchStorage';

describe(churchLogoKey, () => {
  it('files the logo under the organization and church that own it', () => {
    expect(
      churchLogoKey({ organizationId: 'org-1', churchId: 'church-1', name: 'abc123.webp' }),
    ).toBe('org/org-1/church/church-1/logo/abc123.webp');
  });

  it('builds a key the reader can trace back to its owners', () => {
    const key = churchLogoKey({
      organizationId: 'org-1',
      churchId: 'church-1',
      name: 'abc123.webp',
    });

    expect(parseObjectKey(key)?.owners).toStrictEqual([
      { type: 'org', id: 'org-1' },
      { type: 'church', id: 'church-1' },
    ]);
  });

  it('refuses an identifier that would reach another tenant', () => {
    expect(() =>
      churchLogoKey({ organizationId: '../org-2', churchId: 'church-1', name: 'abc123.webp' }),
    ).toThrow('Unsafe object key');
  });
});
