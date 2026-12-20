'use client';

import { UserAvatar } from '@sundae/app-users/ui/web';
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
import { useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'use-intl';
import type {
  ActiveOrganizationSummary,
  OrganizationMemberSummary as Member,
} from '../../contracts';
import { administersOrganization } from '../../roles';
import { MemberRole, useRoleLabel } from './MemberRole';

function UserRow(props: {
  member: Member;
  allChurches: boolean;
  onSelect: (id: string, button: HTMLButtonElement) => void;
}) {
  const format = useFormatter();
  const t = useTranslations('Organization');
  const churches = props.allChurches
    ? t('all_churches')
    : props.member.churches?.map((church) => church.name).join(', ');
  return (
    <TableRow className="relative">
      <TableCell>
        <button
          type="button"
          className="flex cursor-pointer items-center gap-2.5 text-start after:absolute after:inset-0"
          onClick={(event) => {
            props.onSelect(props.member.id, event.currentTarget);
          }}
        >
          <UserAvatar user={props.member.user} />
          <span className="grid min-w-0">
            <span className="text-label wrap-anywhere">{props.member.user.name}</span>
            <span className="text-caption wrap-anywhere text-muted-foreground">
              {props.member.user.email}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-2 @min-[600px]:hidden">
              <MemberRole role={props.member.role} />
              <span className="text-caption text-subtle-foreground">{churches}</span>
            </span>
          </span>
        </button>
      </TableCell>
      <TableCell className="hidden @min-[600px]:table-cell">
        <MemberRole role={props.member.role} />
      </TableCell>
      {props.member.churches && (
        <TableCell className="hidden wrap-anywhere text-subtle-foreground @min-[600px]:table-cell">
          {churches === '' ? '—' : churches}
        </TableCell>
      )}
      <TableCell className="hidden text-subtle-foreground @min-[780px]:table-cell">
        {format.dateTime(props.member.createdAt, { dateStyle: 'medium', timeZone: 'UTC' })}
      </TableCell>
      <TableCell>
        <ChevronRightIcon aria-hidden="true" className="ms-auto size-4 text-muted-foreground" />
      </TableCell>
    </TableRow>
  );
}

const emptyFilters = { query: '', role: '', churchId: '' };

export function MemberTable(props: {
  members: Member[];
  churches: ActiveOrganizationSummary['churches'];
  onSelect: (id: string, button: HTMLButtonElement) => void;
}) {
  const roleLabel = useRoleLabel();
  const roles = [...new Set(props.members.map((member) => member.role))];
  const t = useTranslations('Organization');
  const locale = useLocale();
  const [filters, setFilters] = useState(emptyFilters);
  const { query, role, churchId } = filters;
  const [ascending, setAscending] = useState(true);
  const search = query.trim().toLocaleLowerCase(locale);
  const results = props.members
    .filter(
      (member) =>
        (!role || member.role === role) &&
        (!churchId ||
          administersOrganization(member.role) ||
          member.churches?.some((church) => church.id === churchId)) &&
        [member.user.name, member.user.email].some((value) =>
          value.toLocaleLowerCase(locale).includes(search),
        ),
    )
    .toSorted((a, b) => a.user.name.localeCompare(b.user.name, locale) * (ascending ? 1 : -1));
  const Arrow = ascending ? ArrowUpIcon : ArrowDownIcon;
  const filtered = Boolean(query || role || churchId);
  return (
    <div className="@container grid grid-cols-1 gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          className="basis-full @min-[560px]:flex-1"
          label={t('search')}
          value={query}
          onChange={(value) => {
            setFilters({ ...filters, query: value });
          }}
        />
        <div className="flex w-full flex-wrap gap-2 @min-[560px]:w-auto [&>div]:min-w-0 [&>div]:grow">
          <NativeSelect
            className="@min-[560px]:max-w-44"
            aria-label={t('filter_role')}
            value={role}
            onChange={(event) => {
              setFilters({ ...filters, role: event.target.value });
            }}
          >
            <NativeSelectOption value="">{t('all_roles')}</NativeSelectOption>
            {roles.map((item) => (
              <NativeSelectOption key={item} value={item}>
                {roleLabel(item)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {!!props.churches?.length && (
            <NativeSelect
              className="@min-[560px]:max-w-44"
              aria-label={t('filter_church')}
              value={churchId}
              onChange={(event) => {
                setFilters({ ...filters, churchId: event.target.value });
              }}
            >
              <NativeSelectOption value="">{t('all_churches')}</NativeSelectOption>
              {props.churches.map(({ id, name }) => (
                <NativeSelectOption key={id} value={id}>
                  {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </div>
      </div>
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
              {props.churches && (
                <TableHead className="hidden @min-[600px]:table-cell">{t('churches')}</TableHead>
              )}
              <TableHead className="hidden w-[19%] @min-[780px]:table-cell">{t('added')}</TableHead>
              <TableHead className="w-10">
                <span className="sr-only">{t('details')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.map((member) => (
              <UserRow
                key={member.id}
                member={member}
                allChurches={!!props.churches?.length && administersOrganization(member.role)}
                onSelect={props.onSelect}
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
