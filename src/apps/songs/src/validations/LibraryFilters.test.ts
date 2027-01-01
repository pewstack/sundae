import { describe, expect, it } from 'vitest';
import { songsChangeSchema, songsQuerySchema } from './index';

describe('Library filters', () => {
  it.each([{ minTempo: 120, maxTempo: 90 }, { minTempo: 0 }, { tags: ['Morning'] }])(
    'rejects invalid criteria for browsing and saved searches in case %#',
    (criteria) => {
      const filters = { tab: 'all_songs', page: 0, descending: false, criteria };
      const value = { name: 'Morning', search: '', filters, archived: false };

      expect(songsQuerySchema.safeParse({ section: 'library', filters }).success).toBeFalsy();
      expect(
        songsChangeSchema.safeParse({
          type: 'preferences',
          edit: { setting: 'search', value },
        }).success,
      ).toBeFalsy();
    },
  );
});
