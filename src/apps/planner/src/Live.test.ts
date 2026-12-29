import { describe, expect, it } from 'vitest';
import type { LiveCommand } from './contracts';
import { applyCommand, liveBoard, liveClock, prepareRun } from './Live';
import { newItem } from './Order';

const actor = { userId: 'owner', device: 'desk', name: 'Jo', canDirect: true };

function service() {
  const start = Date.parse('2026-03-08T06:59:55Z');
  const opening = {
    ...newItem(),
    section: 'before' as const,
    title: 'Welcome',
    duration: 10,
    cue: 'Mic 2',
  };
  const middle = { ...newItem(), title: 'Reading', duration: 30, technical: 'Spotlight' };
  const last = { ...newItem(), section: 'after' as const, title: 'Goodbye', duration: 0 };
  const plan: Parameters<typeof prepareRun>[0] = {
    version: 1,
    timezone: 'America/New_York',
    serviceId: 'first',
    order: {
      targetMinutes: null,
      items: [
        { ...newItem(), kind: 'heading', title: 'Heading' },
        { ...newItem(), serviceIds: ['second'], title: 'Other start' },
        middle,
        last,
        opening,
      ],
    },
  };
  const run = prepareRun(plan);
  return {
    plan,
    run,
    opening,
    middle,
    last,
    start,
    send: (command: LiveCommand, seconds: number) =>
      applyCommand(run, { command, actor, now: start + seconds * 1000 }),
    view: (backstage = true) => liveBoard(run, { ...actor, backstage, planned: prepareRun(plan) }),
  };
}

describe('Planner Live', () => {
  it('keeps the original cues and flags only changes to this service on stage', () => {
    const { plan, opening, middle, send, view, start } = service();

    expect(view().backstage?.startedAt).toBeUndefined();

    send({ type: 'start' }, 4);
    send({ type: 'pause' }, 7);
    plan.version += 1;
    plan.order.items.push({ ...newItem(), serviceIds: ['second'] });
    middle.notes = 'Updated notes';

    expect(view().backstage).toMatchObject({ startedAt: start + 4000, orderChanged: false });

    opening.cue = 'Mic 3';

    expect(view().backstage).toMatchObject({ cues: ['Mic 2'], orderChanged: true });

    opening.cue = 'Mic 2';

    expect(view().backstage?.orderChanged).toBeFalsy();

    plan.order.items = [middle];

    expect(view()).toMatchObject({
      status: 'paused',
      current: 'Welcome',
      next: 'Reading',
      backstage: { orderChanged: true },
    });
  });

  it('uses the service order through a clock change, excludes pauses and waits for the director in overtime', () => {
    const { send, view, start, middle } = service();

    expect(view()).toMatchObject({ status: 'waiting', current: 'Welcome', next: 'Reading' });

    send({ type: 'start' }, 0);

    expect(liveClock(view(), start + 6300)).toStrictEqual({
      elapsed: 6,
      remaining: 4,
      total: 6,
      finish: start + 40_000,
    });

    send({ type: 'pause' }, 9.5);

    expect(liveClock(view(), start + 29_000)).toMatchObject({ elapsed: 9, remaining: 1, total: 9 });

    send({ type: 'resume' }, 29.5);

    expect(liveClock(view(), start + 32_000)).toStrictEqual({
      elapsed: 12,
      remaining: -2,
      total: 12,
      finish: start + 62_000,
    });

    send({ type: 'go', itemId: middle.id }, 32);

    expect(liveClock(view(), start + 37_000)).toMatchObject({
      elapsed: 5,
      remaining: 25,
      total: 17,
    });
  });

  it('records jumps, explicit skips, repeat visits, zero durations and early endings separately', () => {
    const { send, view, last, opening } = service();
    send({ type: 'start' }, 0);
    send({ type: 'go', itemId: last.id }, 4);

    expect(view().backstage?.items[1]?.result).toBe('skipped');

    send({ type: 'go', itemId: opening.id }, 5);
    send({ type: 'pause' }, 8);
    send({ type: 'skip' }, 20);
    send({ type: 'end' }, 30);

    expect(view().backstage?.items).toMatchObject([
      { elapsed: 7000, result: 'skipped' },
      { elapsed: 0, result: 'played' },
      { elapsed: 1000, result: 'played' },
    ]);
    expect(view().total).toBe(8000);
    expect(send({ type: 'resume' }, 35)).toBe('conflict');

    const early = service();
    early.send({ type: 'start' }, 0);
    early.send({ type: 'end' }, 3);

    expect(early.view().backstage?.items.at(-1)?.result).toBe('pending');
  });

  it('bounds private messages, denies unauthorized control and projects only timing and titles for confidence', () => {
    const { run, send, view } = service();
    send({ type: 'start' }, 0);
    const crew = { ...actor, canDirect: false };
    const { token } = run;

    expect(applyCommand(run, { command: { type: 'takeover' }, actor: crew, now: 1 })).toBe(
      'unavailable',
    );

    for (let index = 0; index < 31; index += 1) {
      applyCommand(run, { command: { type: 'reply', text: 'Ready' }, actor: crew, now: index });
    }

    expect(run.token).toBe(token);

    send({ type: 'cue', text: 'Stand by' }, 2);

    expect(view().backstage?.messages).toHaveLength(30);
    expect(view().backstage).toMatchObject({ cues: ['Mic 2'], nextCues: ['Spotlight'] });
    expect(JSON.stringify(view(false))).not.toMatch(
      /Mic 2|Spotlight|Ready|Stand by|desk|Jo|backstage|Goodbye/u,
    );
  });
});
