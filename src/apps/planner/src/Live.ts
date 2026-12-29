import type { LiveBoard, LiveCommand, LiveItem, LiveMessage, ServiceOrder } from './contracts';
import { includesService, orderedItems } from './Order';

export type Run = {
  serviceTypeId?: string;
  items: (LiveItem & { cues: string[] })[];
  messages: LiveMessage[];
  activeCue?: string;
  status: LiveBoard['status'];
  index: number;
  since: number;
  startedAt?: number;
  timezone: string;
  director?: { userId: string; device: string; name: string };
  token: string;
};

export function prepareRun(input: {
  order: ServiceOrder;
  serviceId: string;
  version: number;
  timezone: string;
}): Run {
  const items = orderedItems(input.order.items)
    .filter((item) => item.kind !== 'heading' && includesService(item, input.serviceId))
    .map(({ id, title, section, duration, cue, technical, transition }) => ({
      id,
      title,
      section,
      duration,
      cues: [cue, technical, transition ?? ''].filter(Boolean),
      elapsed: 0,
      result: 'pending' as const,
    }));
  return {
    items,
    index: 0,
    since: 0,
    status: 'waiting',
    messages: [],
    token: String(input.version),
    timezone: input.timezone,
  };
}

type Actor = { userId: string; name: string; device: string; canDirect: boolean };

function controls(run: Run, actor: Pick<Actor, 'userId' | 'device'>) {
  return run.director?.userId === actor.userId && run.director.device === actor.device;
}

function advance(run: Run, target: { index: number; skipped: boolean }) {
  const { index, skipped } = target;
  const item = run.items[run.index];
  const next = run.items[index];
  if (!item || index === run.index || (!next && !skipped)) {
    return false;
  }
  delete run.activeCue;
  if (skipped) {
    item.result = 'skipped';
  }
  if (next) {
    for (const omitted of run.items.slice(run.index + 1, index)) {
      if (omitted.result === 'pending') {
        omitted.result = 'skipped';
      }
    }
    run.index = index;
    next.result = 'played';
  } else {
    run.status = 'ended';
  }
  return true;
}

// Settle the open interval exactly once, including on pauses and revisits.
function move(run: Run, input: { command: LiveCommand; now: number }) {
  const { command, now } = input;
  const current = run.items[run.index];
  if (!current) {
    return false;
  }
  const timing = run.status === 'running';
  if (command.type === 'pause' && timing) {
    run.status = 'paused';
  } else if (command.type === 'resume' && run.status === 'paused') {
    run.status = 'running';
  } else if (command.type === 'end') {
    run.status = 'ended';
  } else if (command.type === 'go' || command.type === 'skip') {
    const index =
      command.type === 'go'
        ? run.items.findIndex((item) => item.id === command.itemId)
        : run.index + 1;
    if (!advance(run, { index, skipped: command.type === 'skip' })) {
      return false;
    }
  } else {
    return false;
  }
  if (timing) {
    current.elapsed += Math.max(0, now - run.since);
  }
  run.since = now;
  return true;
}

export function endRun(run: Run, now: number) {
  move(run, { command: { type: 'end' }, now });
  run.token = crypto.randomUUID();
}

export function applyCommand(run: Run, input: { command: LiveCommand; actor: Actor; now: number }) {
  const { actor, command, now } = input;
  const { userId, name, device } = actor;
  if (run.status === 'ended' || !run.items.length) {
    return 'conflict';
  }
  if (command.type !== 'reply' && !actor.canDirect) {
    return 'unavailable';
  }
  if (run.status === 'waiting') {
    const [first] = run.items;
    if (command.type !== 'start' || !first) {
      return 'conflict';
    }
    run.status = 'running';
    run.startedAt = now;
    run.since = now;
    first.result = 'played';
    run.director = { userId, name, device };
  } else if (command.type === 'takeover') {
    run.director = { userId, name, device };
  } else if (command.type !== 'reply' && !controls(run, actor)) {
    return 'conflict';
  } else if (command.type === 'cue' || command.type === 'reply') {
    run.messages = [
      ...run.messages.slice(-29),
      {
        author: name,
        at: now,
        item: run.index,
        text: command.text,
        type: command.type,
      },
    ];
    // A reply must not invalidate an operator's simultaneous advance.
    if (command.type === 'reply') {
      return 'ok';
    }
    run.activeCue = command.text;
  } else if (!move(run, input)) {
    return 'conflict';
  }
  run.token = crypto.randomUUID();
  return 'ok';
}

// Compare only the fields used on stage, ignoring elapsed time and director actions.
function orderChanged(frozen: Run['items'], current: Run['items']) {
  return (
    frozen.length !== current.length ||
    frozen.some((item, index) => {
      const next = current[index];
      return (
        !next ||
        item.id !== next.id ||
        item.title !== next.title ||
        item.section !== next.section ||
        item.duration !== next.duration ||
        item.cues.length !== next.cues.length ||
        item.cues.some((cue, i) => cue !== next.cues[i])
      );
    })
  );
}

export function liveBoard(
  run: Run,
  viewer: {
    backstage: boolean;
    canDirect: boolean;
    userId: string;
    device: string;
    planned?: Run;
  },
): LiveBoard {
  const { status, index, items, since, timezone } = run;
  const current = status === 'ended' ? undefined : items[index];
  const next = status === 'ended' ? undefined : items[index + 1];
  // Confidence is an allowlist, even when opened by a director.
  const board: LiveBoard = {
    status,
    current: current?.title,
    next: next?.title,
    since,
    timezone,
    elapsed: current?.elapsed ?? 0,
    duration: current?.duration ?? 0,
    total: items.reduce((sum, item) => sum + item.elapsed, 0),
    following: items
      .slice(index + 1)
      .reduce((sum, item) => sum + Math.max(0, item.duration * 1000 - item.elapsed), 0),
  };
  if (viewer.backstage) {
    board.backstage = {
      token: run.token,
      canDirect: viewer.canDirect,
      controlling: viewer.canDirect && controls(run, viewer),
      activeCue: run.activeCue,
      director: run.director?.name,
      index,
      messages: run.messages,
      items: items.map(({ cues: _cues, ...item }) => item),
      cues: current?.cues,
      nextCues: next?.cues,
      startedAt: run.startedAt,
      orderChanged:
        viewer.planned && status !== 'waiting' ? orderChanged(items, viewer.planned.items) : false,
    };
  }
  return board;
}

export function liveClock(board: LiveBoard, now: number) {
  const delta = board.status === 'running' ? Math.max(0, now - board.since) : 0;
  const elapsed = board.elapsed + delta;
  const remaining = board.duration * 1000 - elapsed;
  return {
    elapsed: Math.floor(elapsed / 1000),
    total: Math.floor((board.total + delta) / 1000),
    remaining: Math.ceil(remaining / 1000),
    finish: now + Math.max(0, remaining) + board.following,
  };
}
