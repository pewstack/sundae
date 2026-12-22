import { describe, expect, it } from 'vitest';
import { buildObjectKey, parseObjectKey } from './ObjectKey';

describe(buildObjectKey, () => {
  it('puts the ownership chain in front of the resource', () => {
    expect(
      buildObjectKey({
        owners: [{ type: 'org', id: 'org-1' }],
        resource: 'logo',
        name: 'abc.webp',
      }),
    ).toBe('org/org-1/logo/abc.webp');
  });

  it('nests a church inside the organization that runs it', () => {
    expect(
      buildObjectKey({
        owners: [
          { type: 'org', id: 'org-1' },
          { type: 'church', id: 'church-1' },
        ],
        resource: 'logo',
        name: 'abc.webp',
      }),
    ).toBe('org/org-1/church/church-1/logo/abc.webp');
  });

  it('rejects an identifier that would climb out of its prefix', () => {
    expect(() =>
      buildObjectKey({ owners: [{ type: 'org', id: '..' }], resource: 'logo', name: 'abc.webp' }),
    ).toThrow('Unsafe object key');
  });

  it('rejects an identifier carrying a separator', () => {
    expect(() =>
      buildObjectKey({
        owners: [{ type: 'org', id: 'org-1/org-2' }],
        resource: 'logo',
        name: 'abc.webp',
      }),
    ).toThrow('Unsafe object key');
  });

  it('rejects an object nothing owns', () => {
    expect(() => buildObjectKey({ owners: [], resource: 'logo', name: 'abc.webp' })).toThrow(
      'Unsafe object key',
    );
  });
});

describe(parseObjectKey, () => {
  it('reads back what was built', () => {
    expect(parseObjectKey('org/org-1/church/church-1/logo/abc.webp')).toStrictEqual({
      owners: [
        { type: 'org', id: 'org-1' },
        { type: 'church', id: 'church-1' },
      ],
      resource: 'logo',
      name: 'abc.webp',
    });
  });

  it('refuses a key with no ownership chain', () => {
    expect(parseObjectKey('logo/abc.webp')).toBeUndefined();
  });

  it('refuses a half-finished chain', () => {
    expect(parseObjectKey('org/org-1/church/logo/abc.webp')).toBeUndefined();
  });

  it('refuses traversal', () => {
    expect(parseObjectKey('org/../../etc/passwd')).toBeUndefined();
  });

  it('refuses a leading slash', () => {
    expect(parseObjectKey('/org/org-1/logo/abc.webp')).toBeUndefined();
  });
});
