import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { Card, CardTitle } from '@sundae/design-system/components/card';
import type { DataTableQuery } from '@sundae/design-system/components/data-table';
import { DataTable } from '@sundae/design-system/components/data-table';
import { Status } from '@sundae/design-system/components/status';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { expect, within } from 'storybook/test';
import { storyMessages } from './messages';
import { team, tones } from './Patterns';

const members = team.filter((person) => person.name !== null);

function usePagination() {
  const t = useTranslations('Stories');
  return {
    pageSize: 3,
    previous: t('previous_page'),
    next: t('next_page'),
    label: (page: number, pages: number) => t('table_page', { page, pages }),
  };
}

function MemberDirectory() {
  const t = useTranslations('Stories');
  const pagination = usePagination();
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  return (
    <Card>
      <CardTitle>{t('team')}</CardTitle>
      <DataTable
        aria-label={t('team')}
        data={members}
        getRowId={(member) => member.name}
        columns={[
          {
            accessorKey: 'name',
            header: t('members'),
            enableHiding: false,
            cell: ({ row }) => (
              <div className="flex items-center gap-2 text-label text-heading">
                <Avatar className="hidden sm:inline-flex">
                  <AvatarImage src={row.original.art} alt="" />
                </Avatar>
                {row.original.name}
              </div>
            ),
          },
          {
            id: 'role',
            accessorFn: (member) => t(member.role),
            header: t('role'),
            enableGlobalFilter: false,
          },
          {
            id: 'status',
            accessorFn: (member) => t(member.status),
            header: t('response'),
            enableGlobalFilter: false,
            cell: ({ row }) => (
              <Status variant={tones[row.original.status]}>{t(row.original.status)}</Status>
            ),
          },
        ]}
        searchLabel={t('search')}
        filters={[
          {
            columnId: 'status',
            label: t('filter'),
            allLabel: t('all'),
            options: (['accepted', 'waiting', 'declined'] as const).map((status) => ({
              value: t(status),
              label: t(status),
            })),
          },
        ]}
        columnsLabel={t('columns')}
        selection={{
          value: selected,
          onChange: setSelected,
          selectPage: t('select_page'),
          selectRow: (member) => t('select_member', { name: member.name }),
          summary: t('selected_members', {
            count: Object.keys(selected).length,
          }),
        }}
        pagination={pagination}
        empty={t('no_members')}
      />
    </Card>
  );
}

function ServerPages() {
  const t = useTranslations('Stories');
  const pagination = usePagination();
  const [query, setQuery] = useState<DataTableQuery>({
    globalFilter: '',
    columnFilters: [],
    sorting: [],
    pagination: { pageIndex: 0, pageSize: pagination.pageSize },
  });
  const { pageIndex, pageSize } = query.pagination;
  const start = pageIndex * pageSize;
  const matches = members.filter((member) =>
    member.name.toLowerCase().includes(query.globalFilter.toLowerCase()),
  );

  return (
    <DataTable
      aria-label={t('members')}
      getRowId={(member) => member.name}
      data={matches.slice(start, start + pageSize)}
      columns={[
        { accessorKey: 'name', header: t('members'), enableSorting: false },
        {
          id: 'role',
          accessorFn: (member) => t(member.role),
          header: t('role'),
          enableSorting: false,
        },
      ]}
      searchLabel={t('search')}
      empty={t('no_members')}
      pagination={pagination}
      server={{ query, onQueryChange: setQuery, rowCount: matches.length }}
    />
  );
}

const meta = preview.meta({
  title: 'Components/Data display/Data table',
  component: DataTable,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Import DataTable from \`@sundae/design-system/components/data-table\` in a client component. Supply rows, TanStack column definitions, a stable getRowId, an accessible name and translated empty content. For a read-only comparison use [Table](?path=/docs/components-data-display-table--docs).

Choose a column heading to sort ascending, descending or clear the sort. Set enableSorting to false for actions. Provide searchLabel for text search and filters for exact column matches. Use enableGlobalFilter to limit search to specific columns. With columnsLabel, readers can hide columns with text headers. Keep the primary identifier visible with enableHiding set to false.

Selection uses a map of row IDs. The header checkbox applies to the current page. Your app owns the selection and can use those IDs for actions across pages. Pagination is optional and defaults to ten rows when enabled.`,
      },
    },
  },
});

export const Directory = meta.story({
  render: MemberDirectory,
  tags: ['visual'],
  async play({ canvas }) {
    const height = matchMedia('(pointer: coarse)').matches ? 44 : 32;
    const labels = storyMessages().Stories;
    const controls = [
      canvas.getByRole('searchbox'),
      canvas.getByRole('combobox'),
      canvas.getByRole('button', { name: labels.columns }),
      canvas.getByRole('button', { name: labels.next_page }),
    ];
    await expect(controls.map((control) => control.offsetHeight)).toEqual([
      height,
      height,
      height,
      height,
    ]);
  },
});

export const NoMatches = meta.story({
  render: MemberDirectory,
  tags: ['!dev', '!autodocs'],
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: labels.filter }),
      labels.waiting,
    );
    await userEvent.type(canvas.getByRole('searchbox'), 'Amelia');
    await expect(canvas.getByText(labels.no_members)).toBeVisible();
  },
});

export const StageMobile = meta.story({
  render: MemberDirectory,
  tags: ['visual', '!dev', '!autodocs'],
  globals: { theme: 'stage', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    await userEvent.click(canvas.getByRole('button', { name: labels.columns }));
    const menu = within(canvasElement.ownerDocument.body);
    await userEvent.click(menu.getByRole('menuitemcheckbox', { name: labels.role }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(canvas.getByRole('button', { name: labels.next_page }));
    await userEvent.click(canvas.getByRole('checkbox', { name: labels.select_page }));
    await expect(canvas.getByRole('checkbox', { name: /Maya Patel/u })).toBeChecked();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

export const ServerPagination = meta.story({
  render: ServerPages,
  parameters: {
    docs: {
      description: {
        story:
          'Pass server.query and server.onQueryChange to control search, column filters, sorting and zero-based pagination. Return the requested page as data and the filtered total as server.rowCount. This example simulates the server with a local array.',
      },
    },
  },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    await userEvent.click(canvas.getByRole('button', { name: labels.next_page }));
    await expect(canvas.getByText('Maya Patel')).toBeVisible();
    await userEvent.type(canvas.getByRole('searchbox'), 'Léa');
    await expect(canvas.getByText('Léa Martin')).toBeVisible();
    await expect(canvas.getByRole('button', { name: labels.previous_page })).toBeDisabled();
  },
});
