import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestNavigation } from './GuardedNavigation';

describe(requestNavigation, () => {
  beforeEach(() => {
    vi.stubGlobal('document', new EventTarget());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('navigates immediately without a pending edit', () => {
    const navigate = vi.fn<() => void>();
    requestNavigation(navigate);

    expect(navigate).toHaveBeenCalledOnce();
  });

  it('defers the whole operation until an editor confirms navigation', () => {
    const navigate = vi.fn<() => void>();
    let confirm: (() => void) | undefined;
    document.addEventListener('sundae:before-navigate', (event) => {
      if (event instanceof CustomEvent) {
        event.preventDefault();
        confirm = event.detail.proceed;
      }
    });
    requestNavigation(navigate);

    expect(navigate).not.toHaveBeenCalled();

    confirm?.();

    expect(navigate).toHaveBeenCalledOnce();
  });
});
