import { describe, expect, it } from 'vitest';
import { newItem } from './Order';
import { planChanges } from './Publication';

const song = {
  ...newItem(),
  kind: 'song' as const,
  title: 'Light',
  key: 'G',
  revisionId: 'original',
};
const repeat = { ...song, id: 'repeat', key: 'D' };
const welcome = { ...newItem(), title: 'Welcome' };
const previous = {
  id: 'sunday',
  serviceTypeId: 'type',
  serviceName: 'Sunday',
  date: '2030-10-12',
  timezone: 'UTC',
  title: 'Morning',
  scripture: '',
  theme: 'Light',
  notes: '',
  venue: 'Main hall',
  version: 3,
  times: [],
  order: { items: [welcome, song, repeat], targetMinutes: 45 },
};

describe(planChanges, () => {
  it('distinguishes a first publication from an unchanged draft with a later version', () => {
    expect(planChanges(previous)).toStrictEqual([{ kind: 'first' }]);
    expect(planChanges({ ...previous, version: 5 }, previous)).toStrictEqual([]);
  });

  it('identifies repeated songs by appearance and reports new positions', () => {
    const next = {
      ...previous,
      order: {
        items: [
          { ...repeat, key: 'A', revisionId: 'acoustic' },
          song,
          { ...newItem(), title: 'Welcome back' },
        ],
        targetMinutes: 50,
      },
    };
    expect(planChanges(next, previous)).toStrictEqual([
      { kind: 'target_changed' },
      { kind: 'reordered' },
      { kind: 'removed', position: 1, title: 'Welcome' },
      { kind: 'key_changed', position: 1, title: 'Light', from: 'D', to: 'A' },
      { kind: 'revised', position: 1, title: 'Light' },
      { kind: 'added', position: 3, title: 'Welcome back' },
    ]);
  });

  it('summarizes schedule and cue edits without copying notes into the notification', () => {
    const next = {
      ...previous,
      notes: 'New notes',
      times: [{ id: 'early', kind: 'service' as const, dayOffset: 0, time: '10:00', label: '' }],
      order: {
        ...previous.order,
        items: [{ ...welcome, cue: 'Fade', serviceIds: ['early'] }, song, repeat],
      },
    };
    expect(planChanges(next, previous)).toStrictEqual([
      { kind: 'details', fields: ['notes', 'schedule'] },
      { kind: 'updated', position: 1, title: 'Welcome' },
    ]);
  });
});
