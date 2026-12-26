// An editor can cancel the immediate navigation and resume it after confirmation.
export function guardNavigation(proceed: () => void) {
  const event = new CustomEvent('sundae:before-navigate', {
    cancelable: true,
    detail: { proceed },
  });
  return !document.dispatchEvent(event);
}

export function requestNavigation(proceed: () => void) {
  if (!guardNavigation(proceed)) {
    proceed();
  }
}

export async function requestWorkspaceSwitch(proceed: () => Promise<void>, confirm: () => void) {
  // An editor can own the prompt even when its form is hidden or in a portal.
  if (guardNavigation(proceed)) {
    return;
  }
  if (document.querySelector('[data-slot="workspace-content"] [data-unsaved="true"]')) {
    confirm();
    return;
  }
  await proceed();
}
