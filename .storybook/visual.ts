import { afterEach, expect } from 'vitest';
import { page } from 'vitest/browser';

// Capture the rendered story after its interactions, with Storybook's actual locale and viewport.
afterEach(async ({ task }) => {
  const surface = page.getByTestId('visual');
  if (!surface.query()) {
    return;
  }
  if (!('storyId' in task.meta) || typeof task.meta.storyId !== 'string') {
    throw new Error('Missing Storybook ID for visual comparison');
  }
  const element = surface.element();
  await document.fonts.ready;
  await Promise.all(
    [...element.querySelectorAll('img')].map(async (image) => {
      await image.decode();
    }),
  );
  expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);
  if (element.scrollHeight > window.innerHeight) {
    await page.viewport(window.innerWidth, element.scrollHeight);
  }
  await expect.element(surface).toMatchScreenshot(task.meta.storyId, {
    comparatorOptions: { allowedMismatchedPixelRatio: 0.001 },
  });
});
