import { IntlProvider } from 'use-intl';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import messages from '../../locales/en.json';
import { Chart } from './Chart';

describe(Chart, () => {
  it('displays unsupported markup as text in lyrics', async () => {
    const { container } = await render(
      <IntlProvider locale="en" messages={messages}>
        <Chart chart="<b>Morning</b> <script>echo</script>" chords={false} />
      </IntlProvider>,
    );

    await expect.element(page.getByText('Morning <script>echo</script>')).toBeVisible();
    expect(container.querySelector('script')).toBeNull();
  });

  it('exposes a single readable line to screen readers when chords split a word', async () => {
    const line = '[G]Mor[D/F♯]ning [Em7]light';
    await render(
      <IntlProvider locale="en" messages={messages}>
        <Chart chart={line} chords />
      </IntlProvider>,
    );

    await expect.element(page.getByText(line, { exact: true })).toHaveClass('sr-only');

    const chord = page.getByText('D/F♯', { exact: true }).element();

    expect(chord.closest('[aria-hidden]')).toHaveAttribute('aria-hidden', 'true');
    expect(chord.nextElementSibling).toHaveTextContent('ning');
  });
});
