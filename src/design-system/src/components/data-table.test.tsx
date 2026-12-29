import type { RowSelectionState } from '@tanstack/react-table';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { DataTableQuery } from './data-table';
import { DataTable } from './data-table';

const members = [
  { id: 'm1', name: 'Noah', role: 'Reader' },
  { id: 'm2', name: 'Amelia', role: 'Singer' },
  { id: 'm3', name: 'Daniel', role: 'Reader' },
];
const directory = {
  'aria-label': 'Team',
  columns: [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'role', header: 'Role', enableSorting: false },
  ],
  data: members,
  getRowId: (member: (typeof members)[number]) => member.id,
  empty: 'No matches',
  searchLabel: 'Search',
  columnsLabel: 'Columns',
  filters: [
    {
      columnId: 'role',
      label: 'Filter by role',
      allLabel: 'All roles',
      options: [{ value: 'Reader', label: 'Readers' }],
    },
  ],
  pagination: {
    pageSize: 2,
    previous: 'Previous',
    next: 'Next',
    label: (current: number, pages: number) => `${current} of ${pages}`,
  },
};

function SelectableDirectory() {
  const [selected, setSelected] = useState<RowSelectionState>({});
  return (
    <DataTable
      {...directory}
      selection={{
        value: selected,
        onChange: setSelected,
        selectPage: 'Select page',
        selectRow: (member) => `Select ${member.name}`,
        summary: Object.keys(selected).join(', '),
      }}
    />
  );
}

describe(DataTable, () => {
  it('shows every row when pagination is omitted', async () => {
    const data = Array.from({ length: 12 }, (_, index) => ({ id: String(index) }));
    await render(
      <DataTable
        aria-label="Records"
        data={data}
        columns={[{ accessorKey: 'id', header: 'ID' }]}
        getRowId={(record) => record.id}
        empty="No records"
      />,
    );

    await expect.element(page.getByRole('cell', { name: '11' })).toBeVisible();
    await expect.element(page.getByRole('searchbox')).not.toBeInTheDocument();
    await expect.element(page.getByRole('checkbox')).not.toBeInTheDocument();
  });

  it('cycles the sort order before pagination with the keyboard', async () => {
    await render(<DataTable {...directory} />);
    const table = page.getByRole('table', { name: 'Team' });
    const name = table.getByRole('columnheader', { name: 'Name' });
    const first = table.getByRole('cell').first();

    await expect.element(first).toHaveTextContent('Noah');

    await table.getByRole('button', { name: 'Name' }).click();

    await expect.element(name).toHaveAttribute('aria-sort', 'ascending');
    await expect.element(first).toHaveTextContent('Amelia');
    await expect.element(table.getByText('Daniel')).toBeVisible();

    await userEvent.keyboard('{Enter}');

    await expect.element(name).toHaveAttribute('aria-sort', 'descending');
    await expect.element(first).toHaveTextContent('Noah');

    await userEvent.keyboard(' ');

    await expect.element(name).not.toHaveAttribute('aria-sort');
    await expect.element(table.getByText('Amelia')).toBeVisible();
    await expect.element(table.getByRole('button', { name: 'Role' })).not.toBeInTheDocument();
  });

  it('combines search and column filters and returns to the first page', async () => {
    await render(<DataTable {...directory} />);
    const next = page.getByRole('button', { name: 'Next' });
    const search = page.getByRole('searchbox');
    await next.click();

    await expect.element(page.getByText('2 of 2')).toBeVisible();
    await expect.element(next).toBeDisabled();

    await page.getByRole('combobox').selectOptions('Reader');

    await expect.element(page.getByText('1 of 1')).toBeVisible();
    await expect.element(page.getByText('Noah')).toBeVisible();

    await search.fill('AMELIA');

    await expect.element(page.getByText('No matches')).toBeVisible();

    await page.getByRole('combobox').selectOptions('');

    await expect.element(page.getByText('Amelia')).toBeVisible();

    await search.clear();

    await expect.element(page.getByText('1 of 2')).toBeVisible();
  });

  it('selects only the current page and preserves IDs across sorting', async () => {
    await render(<SelectableDirectory />);
    const selectPage = page.getByRole('checkbox', { name: 'Select page' });
    await selectPage.click();

    await expect.element(page.getByText('m1, m2')).toBeVisible();

    await page.getByRole('button', { name: 'Next' }).click();

    await expect.element(page.getByRole('checkbox', { name: 'Select Daniel' })).not.toBeChecked();

    await page.getByRole('button', { name: 'Name' }).click();

    await expect.element(selectPage).toHaveAttribute('aria-checked', 'mixed');
    await expect.element(page.getByRole('checkbox', { name: 'Select Amelia' })).toBeChecked();
    await expect
      .element(page.getByRole('row', { name: /Amelia/u }))
      .toHaveAttribute('data-state', 'selected');
  });

  it('keeps one column visible and spans the empty row across visible cells', async () => {
    await render(<SelectableDirectory />);
    await page.getByRole('button', { name: 'Columns' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Role' }).click();

    await expect
      .element(page.getByRole('menuitemcheckbox', { name: 'Name' }))
      .toHaveAttribute('aria-disabled', 'true');

    await userEvent.keyboard('{Escape}');

    await expect.element(page.getByRole('columnheader', { name: 'Role' })).not.toBeInTheDocument();

    await page.getByRole('searchbox').fill('Missing');

    await expect.element(page.getByRole('cell')).toHaveAttribute('colspan', '2');
    await expect.element(page.getByRole('status')).toHaveTextContent('No matches');
    await expect.element(page.getByRole('checkbox', { name: 'Select page' })).toBeDisabled();
  });

  it('renders the supplied server page and requests changes without processing rows twice', async () => {
    const query: DataTableQuery = {
      globalFilter: 'query',
      columnFilters: [],
      sorting: [{ id: 'name', desc: false }],
      pagination: { pageIndex: 1, pageSize: 2 },
    };
    const changes: DataTableQuery[] = [];
    await render(
      <DataTable
        {...directory}
        data={members.slice(0, 2)}
        server={{
          query,
          rowCount: 6,
          onQueryChange: (next) => {
            changes.push(next);
          },
        }}
      />,
    );

    await expect.element(page.getByText('2 of 3')).toBeVisible();
    await expect.element(page.getByRole('cell').first()).toHaveTextContent('Noah');

    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Name' }).click();
    await page.getByRole('combobox').selectOptions('Reader');
    await page.getByRole('searchbox').fill('Amelia');
    const firstPage = { ...query, pagination: { pageIndex: 0, pageSize: 2 } };

    expect(changes).toStrictEqual([
      { ...query, pagination: { pageIndex: 2, pageSize: 2 } },
      { ...firstPage, sorting: [{ id: 'name', desc: true }] },
      { ...firstPage, columnFilters: [{ id: 'role', value: 'Reader' }] },
      { ...firstPage, globalFilter: 'Amelia' },
    ]);
    await expect.element(page.getByText('2 of 3')).toBeVisible();
  });
});
