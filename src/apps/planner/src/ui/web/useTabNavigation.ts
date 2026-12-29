import { useRef } from 'react';

// Radix activates a tab on focus and again on the same pointer press.
// Report one navigation while keeping automatic keyboard activation.
export function useTabNavigation<T extends string>(tabs: readonly T[], onSelect: (tab: T) => void) {
  const pending = useRef<T>(undefined);
  return (value: string) => {
    const tab = tabs.find((entry) => entry === value);
    if (tab && pending.current !== tab) {
      pending.current = tab;
      queueMicrotask(() => {
        pending.current = undefined;
      });
      onSelect(tab);
    }
  };
}
