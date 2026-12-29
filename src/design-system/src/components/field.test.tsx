import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { Field } from './field';
import { Input } from './input';
import { NativeSelect, NativeSelectOption } from './native-select';
import { Textarea } from './textarea';

describe(Field, () => {
  it('associates the hint and error with the control until the error clears', async () => {
    const view = await render(
      <Field label="Name" description="Shown on the plan." error="Enter a name.">
        <Input />
      </Field>,
    );

    const input = page.getByRole('textbox', { name: 'Name' });
    await page.getByText('Name', { exact: true }).click();

    await expect.element(input).toHaveFocus();
    await expect.element(input).toHaveAttribute('aria-invalid', 'true');
    await expect.element(input).toHaveAccessibleDescription('Shown on the plan. Enter a name.');

    await view.rerender(
      <Field label="Name" description="Shown on the plan.">
        <Input />
      </Field>,
    );

    await expect.element(input).toHaveAccessibleDescription('Shown on the plan.');
    await expect.element(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('preserves an existing control ID and additional description', async () => {
    await render(
      <>
        <span id="format">Use letters.</span>
        <Field label="Title" aria-describedby="format" error="Enter a title.">
          <Input id="title" />
        </Field>
      </>,
    );
    const input = page.getByRole('textbox', { name: 'Title' });

    await expect.element(input).toHaveAttribute('id', 'title');
    await expect.element(input).toHaveAccessibleDescription('Use letters. Enter a title.');
  });

  it('keeps the input description when adding a field error', async () => {
    await render(
      <>
        <span id="format">Use letters.</span>
        <Field label="Title" error="Enter a title.">
          <Input aria-describedby="format" aria-invalid={false} />
        </Field>
      </>,
    );
    const input = page.getByRole('textbox', { name: 'Title' });

    await expect.element(input).toHaveAccessibleDescription('Use letters. Enter a title.');
    await expect.element(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('labels the select inside its wrapper and preserves separate descriptions', async () => {
    await render(
      <>
        <Field label="Venue" description="Choose a room.">
          <NativeSelect>
            <NativeSelectOption value="hall">Hall</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field label="Notes" error="Enter a note.">
          <Textarea />
        </Field>
      </>,
    );

    await expect
      .element(page.getByRole('combobox', { name: 'Venue' }))
      .toHaveAccessibleDescription('Choose a room.');
    await expect
      .element(page.getByRole('textbox', { name: 'Notes' }))
      .toHaveAccessibleDescription('Enter a note.');
  });
});
