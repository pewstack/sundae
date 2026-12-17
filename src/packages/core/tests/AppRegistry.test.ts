import type { AppDefinition } from '@sundae/core/apps';
import { createAppRegistry } from '@sundae/core/apps';
import { describe, expect, it } from 'vitest';

const people = {
  id: 'people',
  nameTransKey: 'People.name',
  descriptionTransKey: 'People.description',
} satisfies AppDefinition;

const calendar = {
  id: 'calendar',
  nameTransKey: 'Calendar.name',
  descriptionTransKey: 'Calendar.description',
} satisfies AppDefinition;

const reminders = {
  id: 'reminders',
  nameTransKey: 'Reminders.name',
  descriptionTransKey: 'Reminders.description',
  depends_on: ['calendar'],
} satisfies AppDefinition;

describe(createAppRegistry, () => {
  it('rejects duplicate app IDs', () => {
    expect(() => createAppRegistry({ installed: [people, people] })).toThrow(
      'Duplicate app ID: people',
    );
  });

  it('rejects duplicate permission keys in one app', () => {
    const view = {
      key: 'people.view',
      titleTransKey: 'People.permissions.view',
      descrTransKey: 'People.permissions.view_description',
    };
    const app = { ...people, permissions: [view, { ...view, titleTransKey: 'People.other' }] };

    expect(() => createAppRegistry({ installed: [app] })).toThrow(
      'Duplicate permission in "people": people.view',
    );
  });

  describe('when no enabled list is given', () => {
    it('runs every installed app', () => {
      const registry = createAppRegistry({ installed: [people, calendar] });

      expect(registry.apps).toStrictEqual([people, calendar]);
      expect(registry.isEnabled('calendar')).toBeTruthy();
    });
  });

  describe('dependencies', () => {
    it('runs an app listed before its dependency', () => {
      const registry = createAppRegistry({ installed: [reminders, calendar] });

      expect(registry.apps).toStrictEqual([reminders, calendar]);
    });

    it('rejects a missing dependency when all installed apps run', () => {
      expect(() => createAppRegistry({ installed: [reminders] })).toThrow(
        'Missing dependencies for "reminders": calendar',
      );
    });

    it('rejects a disabled dependency of an enabled app', () => {
      expect(() =>
        createAppRegistry({ installed: [calendar, reminders], enabled: ['reminders'] }),
      ).toThrow('Missing dependencies for "reminders": calendar');
    });

    it('ignores dependencies of disabled apps', () => {
      const registry = createAppRegistry({ installed: [reminders, people], enabled: ['people'] });

      expect(registry.apps).toStrictEqual([people]);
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
