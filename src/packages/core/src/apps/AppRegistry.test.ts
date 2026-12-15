import { describe, expect, it } from 'vitest';
import { createAppRegistry } from './AppRegistry';

const people = { id: 'people', path: '/people' };
const calendar = { id: 'calendar', path: '/calendar' };

describe(createAppRegistry, () => {
  describe('when no enabled list is given', () => {
    it('runs every installed app', () => {
      const registry = createAppRegistry({ installed: [people, calendar] });

      expect(registry.apps).toStrictEqual([people, calendar]);
      expect(registry.isEnabled('calendar')).toBeTruthy();
    });
  });

  describe('when an enabled list is given', () => {
    it('leaves out installed apps outside the list', () => {
      const registry = createAppRegistry({
        installed: [people, calendar],
        enabled: ['people'],
      });

      expect(registry.apps).toStrictEqual([people]);
      expect(registry.isEnabled('calendar')).toBeFalsy();
    });

    it('runs no app for an empty list', () => {
      const registry = createAppRegistry({ installed: [people], enabled: [] });

      expect(registry.apps).toStrictEqual([]);
    });

    it('rejects an identifier no installed package provides', () => {
      expect(() =>
        createAppRegistry({ installed: [people], enabled: ['people', 'publishing'] }),
      ).toThrow('No installed app package provides: publishing');
    });
  });

  it('reports an app nobody installed as disabled', () => {
    const registry = createAppRegistry({ installed: [people] });

    expect(registry.isEnabled('services')).toBeFalsy();
  });
});
