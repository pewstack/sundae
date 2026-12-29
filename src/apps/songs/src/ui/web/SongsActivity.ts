import { createContext, use, useEffect, useRef } from 'react';

/** Counts the open editors a background refresh has to wait for. */
export type SongsActivity = { current: number };

export const SongsActivityContext = createContext<SongsActivity | undefined>(undefined);

/**
 * Tracks the editors open below the workspace.
 * @returns The activity to share with them and to pass to the snapshot hook.
 */
export function useSongsActivity(): SongsActivity {
  return useRef(0);
}

/**
 * Reports whether the member is in the middle of an edit or an open overlay.
 * @param activity - The workspace activity, when the host tracks one.
 * @returns Whether a background refresh would interrupt the member.
 */
export function busy(activity?: SongsActivity) {
  // Every dialog and popover renders into a portal, outside the workspace tree.
  return (activity?.current ?? 0) > 0 || Boolean(document.querySelector('[role="dialog"]'));
}

/** Holds back a background refresh for as long as the editor stays open. */
export function useEditingHold() {
  const activityRef = use(SongsActivityContext);
  useEffect(() => {
    if (activityRef) {
      activityRef.current += 1;
    }
    return () => {
      if (activityRef) {
        activityRef.current -= 1;
      }
    };
  }, [activityRef]);
}
