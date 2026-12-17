import preview from '@sundae/storybook/preview';
import { expect } from 'storybook/test';
import { Directory } from './Directory';
import { storyMessages } from './messages';

const meta = preview.meta({
  title: 'Patterns/Record management',
  tags: ['fictional'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          'Keep the search term in view, show an explicit way to clear a filter and preserve check-ins when the list changes. Loading, no results and a failed request each call for different feedback.',
      },
    },
  },
});

export const People = meta.story({
  render: () => <Directory />,
  async play({ canvas, userEvent }) {
    const search = canvas.getByRole('searchbox');
    await userEvent.type(search, 'Léa');
    await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
    await expect(canvas.getByText('Léa Martin')).toBeVisible();
  },
});

export const CheckIns = meta.story({
  render: () => <Directory mode="check-in" />,
  async play({ canvas, globals, userEvent }) {
    const label = storyMessages(globals.locale).Stories.checked_in;
    const count = canvas.getByRole('progressbar', { name: label });
    const first = canvas.getByRole('checkbox', { name: /Amelia Brooks/u });
    await userEvent.click(first);
    await expect(count).toHaveAttribute('aria-valuenow', '1');
    await userEvent.type(canvas.getByRole('searchbox'), 'Léa');
    await expect(count).toHaveAttribute('aria-valuenow', '1');
  },
});

export const Loading = meta.story({
  render: () => <Directory mode="loading" />,
});
export const NoResults = meta.story({
  render: () => <Directory initialSearch="Alex" />,
});
export const Unavailable = meta.story({
  render: () => <Directory mode="error" />,
});
