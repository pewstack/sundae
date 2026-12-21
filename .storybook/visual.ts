import { afterEach, expect } from 'vitest';
import { page } from 'vitest/browser';

// Check for horizontal overflow after story interactions.
afterEach(async () => {
  const element = page.getByTestId('visual').query();
  if (!element) {
    return;
  }
  await document.fonts.ready;
  await Promise.all(
    [...element.querySelectorAll('img')].map(async (image) => {
      await image.decode();
    }),
  );
  expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);
});
