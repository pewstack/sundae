import { describe, expect, it } from 'vitest';
import { createAppCatalog } from './AppCatalog';
import type { AppDefinition } from './AppDefinition';
import { dependencyGroup, resolveEnabledApps } from './AppEnablement';

const services = {
  id: 'services',
  nameTransKey: 'Services.name',
  descriptionTransKey: 'Services.description',
} satisfies AppDefinition;

const scheduling = {
  id: 'scheduling',
  nameTransKey: 'Scheduling.name',
  descriptionTransKey: 'Scheduling.description',
  depends_on: ['services'],
} satisfies AppDefinition;

const rosters = {
  id: 'rosters',
  nameTransKey: 'Rosters.name',
  descriptionTransKey: 'Rosters.description',
  depends_on: ['scheduling'],
} satisfies AppDefinition;

const songs = {
  id: 'songs',
  nameTransKey: 'Songs.name',
  descriptionTransKey: 'Songs.description',
} satisfies AppDefinition;

const catalog = createAppCatalog({ installed: [services, scheduling, rosters, songs] });

const resolve = (enabledIds: readonly string[]) =>
  resolveEnabledApps({ catalog, enabledIds }).map((app) => app.id);

describe(resolveEnabledApps, () => {
  it('runs the apps a church enabled, in catalog order', () => {
    expect(resolve(['songs', 'services'])).toStrictEqual(['services', 'songs']);
  });

  it('runs no app for a church that enabled none', () => {
    expect(resolve([])).toStrictEqual([]);
  });

  it('ignores an identifier no installed package provides', () => {
    expect(resolve(['services', 'publishing'])).toStrictEqual(['services']);
  });

  it('runs an app whose dependency is enabled', () => {
    expect(resolve(['scheduling', 'services'])).toStrictEqual(['services', 'scheduling']);
  });

  it('drops an app whose dependency the church left off', () => {
    expect(resolve(['scheduling', 'songs'])).toStrictEqual(['songs']);
  });

  it('drops a chain of dependants when their root is off', () => {
    expect(resolve(['rosters', 'scheduling', 'songs'])).toStrictEqual(['songs']);
  });

  it('keeps a chain whose root is on', () => {
    expect(resolve(['rosters', 'scheduling', 'services'])).toStrictEqual([
      'services',
      'scheduling',
      'rosters',
    ]);
  });

  it('drops both apps of a mutually dependent pair when one is off', () => {
    const left = { ...songs, id: 'left', depends_on: ['right'] };
    const right = { ...songs, id: 'right', depends_on: ['left'] };
    const pair = createAppCatalog({ installed: [left, right] });

    expect(resolveEnabledApps({ catalog: pair, enabledIds: ['left'] })).toStrictEqual([]);
    expect(resolveEnabledApps({ catalog: pair, enabledIds: ['left', 'right'] })).toHaveLength(2);
  });

  it('leaves the catalog unchanged', () => {
    resolve(['scheduling']);

    expect(catalog.apps).toHaveLength(4);
  });

  describe('required apps', () => {
    const users = { ...songs, id: 'users', required: true };

    it('runs a required app for a church that enabled nothing', () => {
      const withUsers = createAppCatalog({ installed: [users, songs] });

      expect(resolveEnabledApps({ catalog: withUsers, enabledIds: [] }).map((app) => app.id)) //
        .toStrictEqual(['users']);
    });

    it('runs an app depending on a required app the church never enabled', () => {
      const churches = { ...songs, id: 'churches', depends_on: ['users'] };
      const withUsers = createAppCatalog({ installed: [users, churches] });

      expect(
        resolveEnabledApps({ catalog: withUsers, enabledIds: ['churches'] }).map((app) => app.id),
      ).toStrictEqual(['users', 'churches']);
    });
  });
});

describe(dependencyGroup, () => {
  it('groups an app alone when nothing depends back on it', () => {
    expect(dependencyGroup(catalog.apps, 'songs')).toStrictEqual(['songs']);
  });

  it('groups an app alone along a chain with no cycle back to it', () => {
    expect(dependencyGroup(catalog.apps, 'rosters')).toStrictEqual(['rosters']);
  });

  it('groups mutually dependent apps together', () => {
    const left = { ...songs, id: 'left', depends_on: ['right'] };
    const right = { ...songs, id: 'right', depends_on: ['left'] };
    const pair = createAppCatalog({ installed: [left, right] });

    expect(dependencyGroup(pair.apps, 'left').toSorted()).toStrictEqual(['left', 'right']);
    expect(dependencyGroup(pair.apps, 'right').toSorted()).toStrictEqual(['left', 'right']);
  });

  it('groups only the cycle in a longer dependency chain', () => {
    const left = { ...songs, id: 'left', depends_on: ['right'] };
    const right = { ...songs, id: 'right', depends_on: ['left'] };
    const outer = { ...songs, id: 'outer', depends_on: ['left'] };
    const chain = createAppCatalog({ installed: [left, right, outer] });

    expect(dependencyGroup(chain.apps, 'outer')).toStrictEqual(['outer']);
    expect(dependencyGroup(chain.apps, 'left').toSorted()).toStrictEqual(['left', 'right']);
  });
});
