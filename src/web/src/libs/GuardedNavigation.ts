// An editor can cancel the immediate navigation and resume it after confirmation.
export function requestNavigation(proceed: () => void) {
  const event = new CustomEvent('sundae:before-navigate', {
    cancelable: true,
    detail: { proceed },
  });
  if (document.dispatchEvent(event)) {
    proceed();
  }
}
