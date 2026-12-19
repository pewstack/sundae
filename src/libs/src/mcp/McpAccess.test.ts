import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import type { AppDefinition } from '../registry/AppDefinition';
import { authorizeMcpTool } from './McpAccess';
import { defineMcpTool } from './McpTool';

const counter = {
  id: 'counter',
  nameTransKey: 'Counter.name',
  descriptionTransKey: 'Counter.description',
} satisfies AppDefinition;

const connector = {
  id: 'mcp',
  nameTransKey: 'Mcp.name',
  descriptionTransKey: 'Mcp.description',
} satisfies AppDefinition;

const readValue = defineMcpTool({
  name: 'counter.read_value',
  descrTransKey: 'Counter.tools.read_value',
  input: z.object({ churchId: z.string() }),
  requires: { resource: 'counter.value', action: 'read' },
  run: async () => await Promise.resolve({ count: 0 }),
});

const incrementValue = defineMcpTool({
  name: 'counter.increment_value',
  descrTransKey: 'Counter.tools.increment_value',
  input: z.object({ churchId: z.string(), increment: z.number() }),
  requires: { resource: 'counter.value', action: 'write' },
  run: async () => await Promise.resolve({ count: 1 }),
});

const decide = (options: {
  tool: typeof readValue;
  permissions: Record<string, readonly ('read' | 'write')[]>;
  enabledApps?: AppDefinition[];
}) =>
  authorizeMcpTool({
    tool: options.tool,
    appId: 'counter',
    permissions: options.permissions,
    enabledApps: options.enabledApps ?? [counter, connector],
    connectorResource: 'mcp.connector',
  });

describe(authorizeMcpTool, () => {
  it('allows a call the role grants in a church running the app', () => {
    expect(
      decide({
        tool: readValue,
        permissions: { 'mcp.connector': ['read'], 'counter.value': ['read'] },
      }),
    ).toBeNull();
  });

  it('refuses a role that may read the resource but not connect a tool', () => {
    expect(decide({ tool: readValue, permissions: { 'counter.value': ['read'] } })).toBe(
      'connector',
    );
  });

  it('refuses a church that does not run the app', () => {
    expect(
      decide({
        tool: readValue,
        permissions: { 'mcp.connector': ['read'], 'counter.value': ['read'] },
        enabledApps: [connector],
      }),
    ).toBe('app');
  });

  it('refuses writing to a role granted only read', () => {
    expect(
      decide({
        tool: incrementValue,
        permissions: { 'mcp.connector': ['read'], 'counter.value': ['read'] },
      }),
    ).toBe('permission');
  });

  it('allows writing to a role granted both actions', () => {
    expect(
      decide({
        tool: incrementValue,
        permissions: { 'mcp.connector': ['read'], 'counter.value': ['read', 'write'] },
      }),
    ).toBeNull();
  });

  it('refuses a role granted nothing', () => {
    expect(decide({ tool: readValue, permissions: {} })).toBe('connector');
  });
});
