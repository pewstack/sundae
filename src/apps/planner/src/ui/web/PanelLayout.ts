// The header scrolls with the workspace. Size the sticky panel to the
// remaining space so its footer stays reachable before and after that scroll.
export function observePanel(
  panel: HTMLElement,
  resize: (size: { width: number; height: number }) => void,
) {
  const workspace = panel.closest('[data-slot="workspace-content"]');
  function fit() {
    const bounds = workspace?.getBoundingClientRect();
    const { top, width } = panel.getBoundingClientRect();
    const available = bounds
      ? Math.min(bounds.bottom, window.innerHeight) - Math.max(top, bounds.top)
      : window.innerHeight;
    resize({ width, height: available - 12 });
  }
  const observer = new ResizeObserver(fit);
  observer.observe(panel);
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

export function fitPanel(panel: HTMLElement) {
  return observePanel(panel, ({ height }) => {
    panel.style.height = `${Math.max(height, window.innerHeight / 2)}px`;
  });
}
