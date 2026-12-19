import { describe, expect, it } from 'vitest';
import { counterMcpTools } from './CounterTools';

const [readValue, incrementValue] = counterMcpTools;

describe('counter MCP tools', () => {
  it('names every tool inside the counter app', () => {
    expect(counterMcpTools.map((tool) => tool.name)).toStrictEqual([
      'counter.read_value',
      'counter.increment_value',
    ]);
  });

  it('separates reading the count from writing it', () => {
    expect(readValue?.requires).toStrictEqual({ resource: 'counter.value', action: 'read' });
    expect(incrementValue?.requires).toStrictEqual({ resource: 'counter.value', action: 'write' });
  });

  it('refuses a call that names no church', () => {
    expect(readValue?.input.safeParse({}).success).toBeFalsy();
    expect(incrementValue?.input.safeParse({ increment: 1 }).success).toBeFalsy();
  });

  it('refuses an increment outside the range the form allows', () => {
    expect(
      incrementValue?.input.safeParse({ churchId: 'church-1', increment: 5 }).success,
    ).toBeFalsy();
  });

  it('accepts an increment the form allows', () => {
    expect(
      incrementValue?.input.safeParse({ churchId: 'church-1', increment: 3 }).success,
    ).toBeTruthy();
  });
});
