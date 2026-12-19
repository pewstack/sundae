import preview from '@sundae/storybook/preview';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { storyMessages } from './messages';
import { StageChart } from './Stage';

function StageExample() {
  const [index, setIndex] = useState(0);
  return <StageChart index={index} onChange={setIndex} />;
}

const meta = preview.meta({
  title: 'Templates/Stage view',
  tags: ['fictional'],
  globals: { theme: 'stage' },
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          'Keep each chord with its lyric fragment so musicians can read from a distance, enlarge the text or print the chart. Use the arrows to change songs. Print the canvas on its own for a light chart without controls. The snippets are original sample lyrics.',
      },
    },
  },
  render: StageExample,
});

export const Chart = meta.story({ tags: ['visual'] });

export const LargePrint = meta.story({
  globals: { viewport: { value: 'mobile' }, locale: 'fr', theme: 'stage' },
  async play({ canvas, userEvent, canvasElement }) {
    const labels = storyMessages('fr').Stories;
    await userEvent.click(canvas.getByRole('switch'));
    await userEvent.click(canvas.getByRole('button', { name: labels.next_song }));
    await expect(canvas.getByText(labels.river)).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});
