import { getLogger } from '@logtape/logtape';
import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { createDbConnection } from '../db/DbConnection';
import type { AppDefinition } from '../registry/AppDefinition';
import type { ObjectStorage } from '../storage/ObjectStorage';
import { resolveMcpTools } from './McpCatalog';
import type { McpToolContext } from './McpTool';
import { defineMcpTool } from './McpTool';

const noopStorage: ObjectStorage = {
  put: async () => {
    await Promise.resolve();
  },
  get: async () => {
    await Promise.resolve();
  },
  remove: async () => {
    await Promise.resolve();
  },
};

const people = {
  id: 'people',
  nameTransKey: 'People.name',
  descriptionTransKey: 'People.description',
  permissions: [
    {
      key: 'people.records',
      actions: ['read'],
      titleTransKey: 'People.permissions.records',
      descrTransKey: 'People.permissions.records_description',
    },
  ],
} satisfies AppDefinition;

const calendar = {
  id: 'calendar',
  nameTransKey: 'Calendar.name',
  descriptionTransKey: 'Calendar.description',
  permissions: [
    {
      key: 'calendar.events',
      actions: ['read'],
      titleTransKey: 'Calendar.permissions.events',
      descrTransKey: 'Calendar.permissions.events_description',
    },
  ],
} satisfies AppDefinition;

const listPeople = defineMcpTool({
  name: 'people.list',
  descrTransKey: 'People.tools.list',
  input: z.object({ churchId: z.string() }),
  requires: { resource: 'people.records', action: 'read' },
  run: async (input) => {
    await Promise.resolve();

    return { churchId: input.churchId };
  },
});

const listEvents = defineMcpTool({
  name: 'calendar.list',
  descrTransKey: 'Calendar.tools.list',
  input: z.object({ churchId: z.string() }),
  requires: { resource: 'calendar.events', action: 'read' },
  run: async () => await Promise.resolve([]),
});

describe(resolveMcpTools, () => {
  it('collects the tools of the given apps in app order', () => {
    const tools = resolveMcpTools({
      apps: [people, calendar],
      registry: { people: [listPeople], calendar: [listEvents] },
    });

    expect(tools.map((tool) => tool.name)).toStrictEqual(['people.list', 'calendar.list']);
  });

  it('omits the tools of an app that is not running', () => {
    const tools = resolveMcpTools({
      apps: [people],
      registry: { people: [listPeople], calendar: [listEvents] },
    });

    expect(tools.map((tool) => tool.name)).toStrictEqual(['people.list']);
  });

  it('rejects a tool named outside its own app', () => {
    const stray = { ...listEvents, name: 'calendar.list' };

    expect(() => resolveMcpTools({ apps: [people], registry: { people: [stray] } })).toThrow(
      'MCP tool in "people" must be namespaced to it: calendar.list',
    );
  });

  it('rejects a tool declared twice in one app', () => {
    expect(() =>
      resolveMcpTools({ apps: [people], registry: { people: [listPeople, listPeople] } }),
    ).toThrow('Duplicate MCP tool in "people": people.list');
  });

  it('rejects a tool requiring a resource its app never declared', () => {
    const unDeclared = {
      ...listPeople,
      requires: { resource: 'people.secrets', action: 'read' },
    } as const;

    expect(() => resolveMcpTools({ apps: [people], registry: { people: [unDeclared] } })).toThrow(
      'MCP tool "people.list" requires a resource "people" never declared: people.secrets',
    );
  });
});

describe(defineMcpTool, () => {
  // Input is parsed before the handler runs, and a pool connects lazily, so a
  // connection string pointing nowhere never has to resolve.
  const context: McpToolContext = {
    runtime: {
      db: createDbConnection({ connectionString: 'postgresql://nowhere/none' }),
      logger: getLogger(['test']),
      storage: noopStorage,
    },
    userId: 'user-1',
    churchId: 'church-1',
  };

  it('hands the handler input the schema accepted', async () => {
    await expect(listPeople.run({ churchId: 'church-2' }, context)).resolves.toStrictEqual({
      churchId: 'church-2',
    });
  });

  it('rejects input the schema refuses', async () => {
    await expect(listPeople.run({}, context)).rejects.toThrow('Invalid input');
  });
});
