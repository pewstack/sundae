import { describe, expect, it } from 'vitest';
import { actionFor, bindKey, defaultShortcuts, readShortcuts, stageKey } from './Shortcuts';

describe(stageKey, () => {
  it('recognizes keyboard pedals and normalizes printable keys', () => {
    expect(stageKey('PageDown')).toBe('PageDown');
    expect(stageKey(' ')).toBe('Space');
    expect(stageKey('Ж')).toBe('ж');
    expect(stageKey('Enter')).toBe('Enter');
  });

  it.each(['Escape', 'Tab', 'Dead', 'Shift', 'Unidentified'])(
    'reserves %s for the browser',
    (key) => {
      expect(stageKey(key)).toBeUndefined();
    },
  );
});

describe(bindKey, () => {
  it('moves a pedal between actions and persists an empty binding', () => {
    const next = bindKey(defaultShortcuts, { action: 'next_section', key: 'PageDown' });

    expect(next.scroll_down).toBe('');
    expect(actionFor(next, 'PageDown')).toBe('next_section');
    expect(actionFor(next, 'ArrowDown')).toBeUndefined();

    const cleared = bindKey(next, { action: 'next_section', key: '' });

    expect(actionFor(cleared, '')).toBeUndefined();
    expect(readShortcuts(cleared)).toStrictEqual(cleared);
  });

  it('falls back to defaults for ambiguous or malformed saved settings', () => {
    expect(readShortcuts({ ...defaultShortcuts, next: 'PageDown' })).toStrictEqual(
      defaultShortcuts,
    );
    expect(readShortcuts({ ...defaultShortcuts, next: 'Tab' })).toStrictEqual(defaultShortcuts);
    expect(readShortcuts({ next: 9 })).toStrictEqual(defaultShortcuts);
  });
});
