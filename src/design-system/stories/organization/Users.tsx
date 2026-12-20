import { Button } from '@sundae/design-system/components/button';
import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { SearchField } from '@sundae/design-system/components/search-field';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon, SearchXIcon } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { DetailsProps } from './members';
import { churches, roles } from './members';
import { MemberPortrait, RoleBadge } from './UserDetailsControls';

type Member = DetailsProps['member'];

function UserRow(props: { member: Member; onSelect: (button: HTMLButtonElement) => void }) {
  const details = useTranslations('UserDetails');
  const memberOf = props.member.churches.map((church) => details(church)).join(', ');
  const format = useFormatter();
  return (
    <TableRow className="relative">
      <TableCell>
        <button
          type="button"
          onClick={(event) => {
            props.onSelect(event.currentTarget);
          }}
          className="flex cursor-pointer items-center gap-2.5 text-start after:absolute after:inset-0"
        >
          <MemberPortrait member={props.member} />
          <span className="grid min-w-0">
            <span className="text-label wrap-anywhere">{props.member.name}</span>
            <span className="text-caption wrap-anywhere text-muted-foreground">
              {props.member.email}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-2 @min-[600px]:hidden">
              <RoleBadge role={props.member.role} />
              <span className="text-caption wrap-anywhere text-subtle-foreground">{memberOf}</span>
            </span>
          </span>
        </button>
      </TableCell>
      <TableCell className="hidden @min-[600px]:table-cell">
        <RoleBadge role={props.member.role} />
      </TableCell>
      <TableCell className="hidden wrap-anywhere text-subtle-foreground @min-[600px]:table-cell">
        {memberOf || '—'}
      </TableCell>
      <TableCell className="hidden text-subtle-foreground @min-[780px]:table-cell">
        {format.dateTime(props.member.joined, { dateStyle: 'medium' })}
      </TableCell>
      <TableCell>
        <ChevronRightIcon aria-hidden="true" className="ms-auto size-4 text-muted-foreground" />
      </TableCell>
    </TableRow>
  );
}

const emptyFilters = { query: '', role: '', churchId: '' };
type Filters = typeof emptyFilters;

function UserFilters(props: { filters: Filters; onChange: (filters: Filters) => void }) {
  const t = useTranslations('Organization');
  const details = useTranslations('UserDetails');
  const { query, role, churchId } = props.filters;
  return (
    <div className="@container min-w-0 flex-1 basis-xl">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          className="basis-full @min-[560px]:flex-1"
          label={t('search')}
          value={query}
          onChange={(value) => {
            props.onChange({ ...props.filters, query: value });
          }}
        />
        <div className="flex w-full flex-wrap gap-2 @min-[560px]:w-auto [&>div]:min-w-0 [&>div]:grow">
          <NativeSelect
            aria-label={t('filter_role')}
            value={role}
            className="@min-[560px]:max-w-44"
            onChange={(event) => {
              props.onChange({ ...props.filters, role: event.target.value });
            }}
          >
            <NativeSelectOption value="">{t('all_roles')}</NativeSelectOption>
            {roles.map((item) => (
              <NativeSelectOption key={item} value={item}>
                {details(item)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={t('filter_church')}
            value={churchId}
            className="@min-[560px]:max-w-44"
            onChange={(event) => {
              props.onChange({ ...props.filters, churchId: event.target.value });
            }}
          >
            <NativeSelectOption value="">{t('all_churches')}</NativeSelectOption>
            {churches.map((church) => (
              <NativeSelectOption key={church.id} value={church.id}>
                {details(church.id)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>
    </div>
  );
}

export function Users(props: {
  members: Member[];
  onSelect: (index: number, button: HTMLButtonElement) => void;
}) {
  const t = useTranslations('Organization');
  const locale = useLocale();
  const [filters, setFilters] = useState(emptyFilters);
  const { query, role, churchId } = filters;
  const [ascending, setAscending] = useState(true);
  const search = query.trim().toLocaleLowerCase(locale);
  const results = props.members
    .filter(
      (member) =>
        !member.removed &&
        (!role || member.role === role) &&
        (!churchId || member.churches.some((church) => church === churchId)) &&
        [member.name, member.email].some((value) =>
          value.toLocaleLowerCase(locale).includes(search),
        ),
    )
    .toSorted((a, b) => a.name.localeCompare(b.name, locale) * (ascending ? 1 : -1));
  const Arrow = ascending ? ArrowUpIcon : ArrowDownIcon;
  const filtered = Boolean(query || churchId || role);
  return (
    <div className="@container grid grid-cols-1 gap-2">
      <UserFilters filters={filters} onChange={setFilters} />
      {filtered && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <output className="text-body-sm text-muted-foreground">
            {t('user_count', { count: results.length })}
          </output>
          <Button
            variant="link"
            size="sm"
            onClick={() => {
              setFilters(emptyFilters);
            }}
          >
            {t('clear')}
          </Button>
        </div>
      )}
      {results.length ? (
        <Table aria-label={t('users')} className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead
                className="py-0 @min-[600px]:w-[44%] @min-[780px]:w-[37%]"
                aria-sort={ascending ? 'ascending' : 'descending'}
              >
                <button
                  type="button"
                  className="-mx-1.5 flex min-h-control min-w-target cursor-pointer items-center gap-1.5 rounded-sm px-1.5 hover:text-primary focus-visible:-outline-offset-2"
                  onClick={() => {
                    setAscending(!ascending);
                  }}
                >
                  {t('user')}
                  <Arrow aria-hidden="true" className="size-3.5" />
                </button>
              </TableHead>
              <TableHead className="hidden @min-[600px]:table-cell @min-[600px]:w-[24%] @min-[780px]:w-[20%]">
                {t('invite_role_label')}
              </TableHead>
              <TableHead className="hidden @min-[600px]:table-cell">{t('churches')}</TableHead>
              <TableHead className="hidden w-[19%] @min-[780px]:table-cell">{t('added')}</TableHead>
              <TableHead className="w-10">
                <span className="sr-only">{t('details')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.map((member) => (
              <UserRow
                key={member.index}
                member={member}
                onSelect={(button) => {
                  props.onSelect(member.index, button);
                }}
              />
            ))}
          </TableBody>
        </Table>
      ) : (
        <Empty>
          <SearchXIcon aria-hidden="true" />
          <EmptyTitle>{t('no_results')}</EmptyTitle>
        </Empty>
      )}
    </div>
  );
}
