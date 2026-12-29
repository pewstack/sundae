import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Checkbox } from './checkbox';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './table';

describe(Table, () => {
  it('names the table and distinguishes column headers from row labels', async () => {
    await render(
      <Table>
        <TableCaption>Song list</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Song</TableHead>
            <TableHead className="text-end">Duration</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableHead scope="row">By the river</TableHead>
            <TableCell>4 min</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2}>1 song</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );

    const table = page.getByRole('table', { name: 'Song list' });
    const duration = table.getByRole('columnheader', { name: 'Duration' });

    await expect.element(duration).toHaveAttribute('scope', 'col');
    await expect.element(duration).toHaveClass('text-end');
    await expect.element(duration).not.toHaveClass('text-start');
    await expect.element(table.getByRole('rowheader', { name: 'By the river' })).toBeVisible();

    const total = table.getByRole('cell', { name: '1 song' });

    await expect.element(total).toHaveAttribute('colspan', '2');
  });

  it('keeps selection controls in the keyboard tab order', async () => {
    await render(
      <Table aria-label="Team">
        <TableBody>
          <TableRow>
            <TableCell>
              <Checkbox aria-label="Select Amelia" defaultChecked />
            </TableCell>
            <TableHead scope="row">Amelia</TableHead>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const checkbox = page.getByRole('checkbox', { name: 'Select Amelia' });
    await userEvent.tab();

    await expect.element(checkbox).toHaveFocus();

    await userEvent.keyboard(' ');

    await expect.element(checkbox).not.toBeChecked();
  });
});
