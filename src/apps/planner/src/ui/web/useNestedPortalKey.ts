import { useLayoutEffect, useState } from 'react';

// Activity resumes effects inside out. Remount nested portals after the outer
// dialog so that Radix restores focus and pointer events to the topmost one.
export function useNestedPortalKey() {
  const [key, setKey] = useState(0);
  useLayoutEffect(
    () => () => {
      setKey((previous) => previous + 1);
    },
    [],
  );
  return key;
}
