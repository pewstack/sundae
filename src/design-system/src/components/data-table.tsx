'use client';
// The table and its headers keep the same reference when TanStack changes state.
'use no memo';

import { cn } from '@sundae/design-system/lib/utils';
import type {
  ColumnFiltersState,
  Header,
  OnChangeFn,
  PaginationState,
  RowSelectionState,
  SortingState,
  Table as TableInstance,
  TableOptions,
} from '@tanstack/react-table';
import {
  flexRender,
  functionalUpdate,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Columns3Icon,
} from 'lucide-react';
import { Button } from './button';
import { Checkbox } from './checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { Empty } from './empty';
import { NativeSelect, NativeSelectOption } from './native-select';
import { SearchField } from './search-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

export type DataTableQuery = {
  globalFilter: string;
  columnFilters: ColumnFiltersState;
  sorting: SortingState;
  pagination: PaginationState;
};

type ServerData = {
  query: DataTableQuery;
  onQueryChange: (query: DataTableQuery) => void;
  rowCount: number;
};

type Pagination = {
  pageSize?: number;
  previous: string;
  next: string;
  label: (page: number, pages: number) => string;
};

type Selection<T> = {
  value: RowSelectionState;
  onChange: OnChangeFn<RowSelectionState>;
  selectPage: string;
  selectRow: (row: T) => string;
  summary?: React.ReactNode;
};

type Toolbar = {
  searchLabel?: string;
  filters?: {
    columnId: string;
    label: string;
    allLabel: string;
    options: { value: string; label: string }[];
  }[];
  columnsLabel?: string;
};

function serverOptions(server: ServerData) {
  const { query, onQueryChange } = server;
  function resetPage(changes: Partial<DataTableQuery>) {
    onQueryChange({
      ...query,
      ...changes,
      pagination: { ...query.pagination, pageIndex: 0 },
    });
  }
  return {
    manualFiltering: true,
    manualSorting: true,
    rowCount: server.rowCount,
    onGlobalFilterChange: (value: string) => {
      resetPage({ globalFilter: value });
    },
    onColumnFiltersChange: (update) => {
      resetPage({
        columnFilters: functionalUpdate(update, query.columnFilters),
      });
    },
    onSortingChange: (update) => {
      resetPage({ sorting: functionalUpdate(update, query.sorting) });
    },
    onPaginationChange: (update) => {
      onQueryChange({
        ...query,
        pagination: functionalUpdate(update, query.pagination),
      });
    },
  } satisfies Partial<TableOptions<unknown>>;
}

function DataTableToolbar<T>(props: Toolbar & { table: TableInstance<T> }) {
  const columns = props.table.getAllLeafColumns().flatMap((column) => {
    const label = column.columnDef.header;
    return column.getCanHide() && typeof label === 'string' ? [{ column, label }] : [];
  });
  const visible = props.table.getVisibleLeafColumns().length;
  const search: unknown = props.table.getState().globalFilter;

  return (
    <div
      data-slot="data-table-toolbar"
      className="flex min-w-0 flex-wrap items-center gap-2 empty:hidden [&>[data-slot=native-select-wrapper]]:min-w-0"
    >
      {props.searchLabel && (
        <SearchField
          className="flex-1 basis-full sm:max-w-sm sm:basis-52"
          label={props.searchLabel}
          value={typeof search === 'string' ? search : ''}
          onChange={(value) => {
            props.table.setGlobalFilter(value);
          }}
        />
      )}
      {props.filters?.map((filter) => {
        const column = props.table.getColumn(filter.columnId);
        if (!column?.getCanFilter()) {
          return null;
        }
        const value = column.getFilterValue();
        return (
          <NativeSelect
            key={filter.columnId}
            aria-label={filter.label}
            value={typeof value === 'string' ? value : ''}
            onChange={(event) => {
              column.setFilterValue(event.target.value || undefined);
            }}
          >
            <NativeSelectOption value="">{filter.allLabel}</NativeSelectOption>
            {filter.options.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        );
      })}
      {props.columnsLabel && columns.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="ms-auto max-sm:w-control max-sm:px-0" variant="outline">
              <Columns3Icon aria-hidden="true" />
              <span className="max-sm:sr-only">{props.columnsLabel}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {columns.map(({ column, label }) => (
              <DropdownMenuCheckboxItem
                key={column.id}
                checked={column.getIsVisible()}
                disabled={column.getIsVisible() && visible === 1}
                onSelect={(event) => {
                  event.preventDefault();
                }}
                onCheckedChange={(checked) => {
                  column.toggleVisibility(checked);
                }}
              >
                {label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

const sortIcons = { asc: ArrowUpIcon, desc: ArrowDownIcon };
const sortDirections = { asc: 'ascending', desc: 'descending' } as const;

function ColumnHeader<T>(props: { header: Header<T, unknown> }) {
  const { column, colSpan, isPlaceholder } = props.header;
  if (isPlaceholder) {
    return <TableHead colSpan={colSpan} />;
  }
  const label = flexRender(column.columnDef.header, props.header.getContext());
  if (!column.getCanSort()) {
    return <TableHead colSpan={colSpan}>{label}</TableHead>;
  }
  const sort = column.getIsSorted();
  const Icon = sort ? sortIcons[sort] : ArrowUpDownIcon;

  return (
    <TableHead
      colSpan={colSpan}
      aria-sort={sort ? sortDirections[sort] : undefined}
      className="py-0.5"
    >
      <Button
        className="-mx-1.5 px-1.5 text-start text-label text-heading focus-visible:-outline-offset-2"
        variant="ghost"
        onClick={column.getToggleSortingHandler()}
      >
        {label}
        <Icon aria-hidden="true" className={sort ? 'text-primary' : 'text-muted-foreground'} />
      </Button>
    </TableHead>
  );
}

function DataTableHeader<T>(props: { table: TableInstance<T>; selection?: Selection<T> }) {
  const groups = props.table.getHeaderGroups();
  return (
    <TableHeader>
      {groups.map((group) => (
        <TableRow key={group.id}>
          {props.selection && group.depth === 0 && (
            <TableHead rowSpan={groups.length}>
              <Checkbox
                aria-label={props.selection.selectPage}
                disabled={props.table.getRowModel().rows.length === 0}
                checked={
                  props.table.getIsSomePageRowsSelected()
                    ? 'indeterminate'
                    : props.table.getIsAllPageRowsSelected()
                }
                onCheckedChange={(checked) => {
                  props.table.toggleAllPageRowsSelected(checked === true);
                }}
              />
            </TableHead>
          )}
          {group.headers.map((header) => (
            <ColumnHeader key={header.id} header={header} />
          ))}
        </TableRow>
      ))}
    </TableHeader>
  );
}

function DataTableBody<T>(props: {
  table: TableInstance<T>;
  selection?: Selection<T>;
  empty: React.ReactNode;
}) {
  const { rows } = props.table.getRowModel();
  return (
    <TableBody>
      {rows.map((row) => (
        <TableRow key={row.id} data-state={row.getIsSelected() ? 'selected' : undefined}>
          {props.selection && (
            <TableCell>
              <Checkbox
                aria-label={props.selection.selectRow(row.original)}
                checked={row.getIsSelected()}
                onCheckedChange={(checked) => {
                  row.toggleSelected(checked === true);
                }}
              />
            </TableCell>
          )}
          {row.getVisibleCells().map((cell) => (
            <TableCell key={cell.id}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </TableCell>
          ))}
        </TableRow>
      ))}
      {rows.length === 0 && (
        <TableRow>
          <TableCell
            colSpan={props.table.getVisibleLeafColumns().length + (props.selection ? 1 : 0)}
          >
            <Empty>
              <output>{props.empty}</output>
            </Empty>
          </TableCell>
        </TableRow>
      )}
    </TableBody>
  );
}

function DataTablePagination<T>(props: { table: TableInstance<T>; labels: Pagination }) {
  const page = props.table.getState().pagination.pageIndex + 1;
  const pages = props.table.getPageCount();
  return (
    <div className="ms-auto flex items-center gap-2">
      <output className="me-1 text-caption text-subtle-foreground" data-numeric>
        {props.labels.label(page, pages)}
      </output>
      <Button
        aria-label={props.labels.previous}
        variant="outline"
        size="icon"
        disabled={!props.table.getCanPreviousPage()}
        onClick={() => {
          props.table.previousPage();
        }}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </Button>
      <Button
        aria-label={props.labels.next}
        variant="outline"
        size="icon"
        disabled={!props.table.getCanNextPage()}
        onClick={() => {
          props.table.nextPage();
        }}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

export function DataTable<T>(
  props: Toolbar & {
    'aria-label': string;
    className?: string;
    data: T[];
    columns: TableOptions<T>['columns'];
    getRowId: (row: T) => string;
    empty: React.ReactNode;
    selection?: Selection<T>;
    pagination?: Pagination;
    server?: ServerData;
  },
) {
  // oxlint-disable-next-line react/incompatible-library -- This module opts out of memoization for TanStack's mutable instance.
  const table = useReactTable({
    data: props.data,
    columns: props.columns,
    getRowId: props.getRowId,
    enableMultiSort: false,
    sortDescFirst: false,
    defaultColumn: { filterFn: 'equalsString' },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: Math.max(1, props.pagination?.pageSize ?? 10) },
    },
    manualPagination: !!props.server || !props.pagination,
    ...(props.server && serverOptions(props.server)),
    state: {
      ...props.server?.query,
      ...(props.selection && { rowSelection: props.selection.value }),
    },
    enableRowSelection: !!props.selection,
    onRowSelectionChange: props.selection?.onChange,
  });

  return (
    <div data-slot="data-table" className={cn('grid min-w-0 grid-cols-1 gap-2', props.className)}>
      <DataTableToolbar
        table={table}
        searchLabel={props.searchLabel}
        columnsLabel={props.columnsLabel}
        filters={props.filters}
      />
      <Table aria-label={props['aria-label']}>
        <DataTableHeader table={table} selection={props.selection} />
        <DataTableBody table={table} selection={props.selection} empty={props.empty} />
      </Table>
      <div className="flex flex-wrap items-center gap-2 text-caption text-subtle-foreground empty:hidden">
        {props.selection?.summary}
        {props.pagination && table.getPageCount() > 0 && (
          <DataTablePagination table={table} labels={props.pagination} />
        )}
      </div>
    </div>
  );
}
