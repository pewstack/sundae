import type { AppDefinition } from '@sundae/core/apps';
import { createAppCatalog } from '@sundae/core/apps';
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

describe(createAppCatalog, () => {
  it('rejects duplicate app IDs', () => {
    expect(() => createAppCatalog({ installed: [people, people] })).toThrow(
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

    expect(() => createAppCatalog({ installed: [app] })).toThrow(
      'Duplicate permission in "people": people.view',
    );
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

  it('reports an app nobody installed as withheld', () => {
    const catalog = createAppCatalog({ installed: [people] });

    expect(catalog.offers('services')).toBeFalsy();
  });
});
