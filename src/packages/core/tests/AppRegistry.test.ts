import type { AppDefinition } from '@sundae/core/apps';
import { createAppRegistry } from '@sundae/core/apps';
import { describe, expect, it } from 'vitest';

const people = {
  id: 'people',
  nameKey: 'People.name',
  descriptionKey: 'People.description',
  home: { path: '/people' },
  contributes: [{ target: 'calendar.attendees', id: 'people.picker' }],
} satisfies AppDefinition;

const calendar = {
  id: 'calendar',
  nameKey: 'Calendar.name',
  descriptionKey: 'Calendar.description',
  home: { path: '/calendar' },
} satisfies AppDefinition;

const reminders = {
  id: 'reminders',
  nameKey: 'Reminders.name',
  descriptionKey: 'Reminders.description',
  depends_on: ['calendar'],
  contributes: [{ target: 'calendar.actions', id: 'reminders.add' }],
} satisfies AppDefinition;

describe(createAppRegistry, () => {
  it('rejects duplicate app IDs', () => {
    expect(() => createAppRegistry({ installed: [people, people] })).toThrow(
      'Duplicate app ID: people',
    );
  });

  describe('permissions', () => {
    const view = {
      key: 'people.view',
      title: 'People.permissions.view',
      descr: 'People.permissions.view_description',
    };

    it('rejects duplicate permission keys in one app', () => {
      const app = { ...people, permissions: [view, { ...view, title: 'People.other' }] };

      expect(() => createAppRegistry({ installed: [app] })).toThrow(
        'Duplicate permission in "people": people.view',
      );
    });

    it('rejects a native link with an undeclared permission', () => {
      const section = {
        id: 'list',
        labelKey: 'People.list',
        path: '/people',
        permission: view.key,
      };
      const app = { ...people, home: { ...people.home, sections: [section] } };

      expect(() => createAppRegistry({ installed: [app] })).toThrow(
        'Undeclared permission in "people": people.view',
      );
    });
  });

  describe('when no enabled list is given', () => {
    it('runs every installed app', () => {
      const registry = createAppRegistry({ installed: [people, calendar] });

      expect(registry.apps).toStrictEqual([people, calendar]);
      expect(registry.isEnabled('calendar')).toBeTruthy();
    });
  });

  describe('dependencies and contributions', () => {
    it('runs an extension listed before its dependency', () => {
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

    it('ignores dependencies of disabled apps and optional contribution targets', () => {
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
