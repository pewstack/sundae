export const stageActions = [
  'scroll_up',
  'scroll_down',
  'previous',
  'next',
  'previous_section',
  'next_section',
  'toggle_playback',
  'metronome',
] as const;

export type StageAction = (typeof stageActions)[number];
export type Shortcuts = Record<StageAction, string>;

export const defaultShortcuts: Shortcuts = {
  scroll_up: 'PageUp',
  scroll_down: 'PageDown',
  previous: 'ArrowLeft',
  next: 'ArrowRight',
  previous_section: 'ArrowUp',
  next_section: 'ArrowDown',
  toggle_playback: 'p',
  metronome: 'm',
};

export function stageKey(key: string) {
  if (key === ' ') {
    return 'Space';
  }
  if (/^(?:Arrow(?:Left|Right|Up|Down)|Page(?:Up|Down)|Home|End|Enter|Space)$/u.test(key)) {
    return key;
  }
  return /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(key) ? key.toLowerCase() : undefined;
}

export function actionFor(shortcuts: Shortcuts, key: string) {
  return key ? stageActions.find((action) => shortcuts[action] === key) : undefined;
}

// Move the key so one press can never run two commands.
export function bindKey(shortcuts: Shortcuts, binding: { action: StageAction; key: string }) {
  const { action, key } = binding;
  const next = { ...shortcuts };
  const previous = actionFor(shortcuts, key);
  if (previous) {
    next[previous] = '';
  }
  next[action] = key;
  return next;
}

export function readShortcuts(value: unknown): Shortcuts {
  if (!value || typeof value !== 'object') {
    return defaultShortcuts;
  }
  const shortcuts = { ...defaultShortcuts };
  const used = new Set<string>();
  for (const action of stageActions) {
    const key: unknown = Reflect.get(value, action);
    if (typeof key !== 'string' || (key && (stageKey(key) !== key || used.has(key)))) {
      return defaultShortcuts;
    }
    shortcuts[action] = key;
    used.add(key);
  }
  return shortcuts;
}
