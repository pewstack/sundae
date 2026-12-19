import { describe, expect, it } from 'vitest';
import { createAppCatalog } from './AppCatalog';
import type { AppDefinition } from './AppDefinition';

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

describe(createAppCatalog, () => {
  it('rejects duplicate app IDs', () => {
    expect(() => createAppCatalog({ installed: [people, people] })).toThrow(
      'Duplicate app ID: people',
    );
  });

  describe('permissions', () => {
    const view = {
      key: 'people.view',
      actions: ['read'],
      titleTransKey: 'People.permissions.view',
      descrTransKey: 'People.permissions.view_description',
    } satisfies NonNullable<AppDefinition['permissions']>[number];

    it('rejects duplicate permission keys in one app', () => {
      const app = { ...people, permissions: [view, { ...view, titleTransKey: 'People.other' }] };

      expect(() => createAppCatalog({ installed: [app] })).toThrow(
        'Duplicate permission in "people": people.view',
      );
    });

    it('rejects a key another app could own', () => {
      const app = { ...people, permissions: [{ ...view, key: 'contacts.view' }] };

      expect(() => createAppCatalog({ installed: [app] })).toThrow(
        'Permission in "people" must be namespaced to it: contacts.view',
      );
    });

    it('rejects a resource offering no action', () => {
      const app = { ...people, permissions: [{ ...view, actions: [] }] };

      expect(() => createAppCatalog({ installed: [app] })).toThrow(
        'Permission without actions in "people": people.view',
      );
    });

    it('collects the resources of every offered app', () => {
      const app = { ...people, permissions: [view, { ...view, key: 'people.edit' }] };
      const catalog = createAppCatalog({ installed: [app, calendar] });

      expect(catalog.statements).toStrictEqual({
        'people.view': ['read'],
        'people.edit': ['read'],
      });
      expect(catalog.fullPermissions).toStrictEqual(catalog.statements);
    });

    it('leaves out the resources of an app it does not offer', () => {
      const app = { ...people, permissions: [view] };
      const catalog = createAppCatalog({ installed: [app, calendar], offered: ['calendar'] });

      expect(catalog.statements).toStrictEqual({});
    });
  });

  describe('when no offered list is given', () => {
    it('offers every installed app', () => {
      const catalog = createAppCatalog({ installed: [people, calendar] });

      expect(catalog.apps).toStrictEqual([people, calendar]);
      expect(catalog.offers('calendar')).toBeTruthy();
    });
  });

  describe('dependencies', () => {
    it('offers an app listed before its dependency', () => {
      const catalog = createAppCatalog({ installed: [reminders, calendar] });

      expect(catalog.apps).toStrictEqual([reminders, calendar]);
    });

    it('rejects a missing dependency when every installed app is offered', () => {
      expect(() => createAppCatalog({ installed: [reminders] })).toThrow(
        'Missing dependencies for "reminders": calendar',
      );
    });

    it('rejects a dependency the deployment withholds', () => {
      expect(() =>
        createAppCatalog({ installed: [calendar, reminders], offered: ['reminders'] }),
      ).toThrow('Missing dependencies for "reminders": calendar');
    });

    it('ignores dependencies of apps it does not offer', () => {
      const catalog = createAppCatalog({ installed: [reminders, people], offered: ['people'] });

      expect(catalog.apps).toStrictEqual([people]);
    });
  });

  describe('when an offered list is given', () => {
    it('leaves out installed apps outside the list', () => {
      const catalog = createAppCatalog({
        installed: [people, calendar],
        offered: ['people'],
      });

      expect(catalog.apps).toStrictEqual([people]);
      expect(catalog.offers('calendar')).toBeFalsy();
    });

    it('offers no app for an empty list', () => {
      const catalog = createAppCatalog({ installed: [people], offered: [] });

      expect(catalog.apps).toStrictEqual([]);
    });

    it('rejects an identifier no installed package provides', () => {
      expect(() =>
        createAppCatalog({ installed: [people], offered: ['people', 'publishing'] }),
      ).toThrow('No installed app package provides: publishing');
    });
  });

  describe('required apps', () => {
    const users = { ...people, id: 'users', required: true };

    it('offers a required app the deployment leaves out', () => {
      const catalog = createAppCatalog({ installed: [users, people], offered: ['people'] });

      expect(catalog.apps).toStrictEqual([users, people]);
      expect(catalog.offers('users')).toBeTruthy();
    });

    it('offers a required app when the deployment offers nothing else', () => {
      const catalog = createAppCatalog({ installed: [users, people], offered: [] });

      expect(catalog.apps).toStrictEqual([users]);
    });

    it('offers a required app once when the deployment also names it', () => {
      const catalog = createAppCatalog({ installed: [users], offered: ['users'] });

      expect(catalog.apps).toStrictEqual([users]);
    });

    it('offers an app that depends on a required app the deployment leaves out', () => {
      const churches = { ...people, id: 'churches', depends_on: ['users'] };
      const catalog = createAppCatalog({
        installed: [users, churches],
        offered: ['churches'],
      });

      expect(catalog.apps).toStrictEqual([users, churches]);
    });
  });

  it('reports an app nobody installed as withheld', () => {
    const catalog = createAppCatalog({ installed: [people] });

    expect(catalog.offers('services')).toBeFalsy();
  });
});
