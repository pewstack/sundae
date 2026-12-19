import { afterEach, expect } from 'vitest';
import { page } from 'vitest/browser';

// Check the layout after interactions and capture only stories that opt into a screenshot.
afterEach(async ({ task }) => {
  const surface = page.getByTestId('visual');
  if (!surface.query()) {
    return;
  }
  const element = surface.element();
  await document.fonts.ready;
  await Promise.all(
    [...element.querySelectorAll('img')].map(async (image) => {
      await image.decode();
    }),
  );
  expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);
  if (element.dataset.screenshot !== 'true') {
    return;
  }
  if (!('storyId' in task.meta) || typeof task.meta.storyId !== 'string') {
    throw new Error('Missing Storybook ID for visual comparison');
  }
  if (element.scrollHeight > window.innerHeight) {
    await page.viewport(window.innerWidth, element.scrollHeight);
  }
  await expect.element(surface).toMatchScreenshot(task.meta.storyId, {
    comparatorOptions: { allowedMismatchedPixelRatio: 0.001 },
  });
});
