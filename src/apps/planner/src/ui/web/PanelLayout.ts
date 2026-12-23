// The header scrolls with the workspace. Size the sticky panel to the
// remaining space so its footer stays reachable before and after that scroll.
export function fitPanel(panel: HTMLElement) {
  const workspace = panel.closest('[data-slot="workspace-content"]');
  function fit() {
    const bottom = workspace?.getBoundingClientRect().bottom ?? window.innerHeight;
    const available = Math.min(bottom, window.innerHeight) - panel.getBoundingClientRect().top;
    panel.style.height = `${Math.max(available - 12, window.innerHeight / 2)}px`;
  }
  const observer = new ResizeObserver(fit);
  if (workspace) {
    observer.observe(workspace);
    workspace.addEventListener('scroll', fit);
  }
  window.addEventListener('resize', fit);
  window.addEventListener('scroll', fit);
  fit();
  return () => {
    observer.disconnect();
    workspace?.removeEventListener('scroll', fit);
    window.removeEventListener('resize', fit);
    window.removeEventListener('scroll', fit);
  };
}
