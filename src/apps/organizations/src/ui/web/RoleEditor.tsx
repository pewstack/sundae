'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@sundae/design-system/components/item';
import type { PermissionAction, PermissionSet } from '@sundae/libs/registry';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { RoleActions, RoleResource, RoleSummary } from '../../contracts';

const toggle = (
  permissions: PermissionSet,
  resource: string,
  action: PermissionAction,
  granted: boolean,
): PermissionSet => {
  const held = permissions[resource] ?? [];
  const next = granted ? [...new Set([...held, action])] : held.filter((kept) => kept !== action);
  const { [resource]: _dropped, ...rest } = permissions;

  return next.length > 0 ? { ...rest, [resource]: next } : rest;
};

/**
 * Edits what one role may do, as a grid of resources against read and write.
 *
 * The built-in `member` role is edited here like any other, which is how a
 * default member gains permissions; administrators are absent, since they
 * hold everything by definition.
 * @param props Role, resources and the calls behind the buttons.
 * @returns A row for the role with a control per action.
 */
const RoleRow = (props: {
  role: RoleSummary;
  resources: readonly RoleResource[];
  actions: RoleActions;
}) => {
  const t = useTranslations('Organization');
  const [permissions, setPermissions] = useState(props.role.permissions);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unsaved = props.resources.some((resource) =>
    resource.actions.some(
      (action) =>
        Boolean(permissions[resource.key]?.includes(action)) !==
        Boolean(props.role.permissions[resource.key]?.includes(action)),
    ),
  );

  return (
    <Item data-unsaved={unsaved || undefined} className="flex-col items-stretch gap-3">
      <ItemContent>
        <ItemTitle>{props.role.name}</ItemTitle>
        {props.role.name === 'member' && (
          <ItemDescription>{t('role_default_hint')}</ItemDescription>
        )}
      </ItemContent>
      <div className="grid gap-2">
        {props.resources.map((resource) => (
          <div key={resource.key} className="flex flex-wrap items-center gap-4">
            <span className="basis-56">
              <span className="block text-body-sm">{resource.title}</span>
              <span className="block text-body-sm text-subtle-foreground">
                {resource.description}
              </span>
            </span>
            {resource.actions.map((action) => {
              const label = action === 'read' ? t('permission_read') : t('permission_write');

              return (
                <span key={action} className="flex items-center gap-2 text-body-sm">
                  <Checkbox
                    // The visible word alone would read as "Read" on every
                    // row, so the name carries the resource it belongs to
                    aria-label={`${label} ${resource.title}`}
                    checked={permissions[resource.key]?.includes(action) ?? false}
                    onCheckedChange={(checked) => {
                      setPermissions(toggle(permissions, resource.key, action, checked === true));
                    }}
                  />
                  <span aria-hidden="true">{label}</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex gap-3">
        <Button
          size="sm"
          loading={saving}
          onClick={async () => {
            setError(null);
            setSaving(true);

            try {
              await props.actions.save({ name: props.role.name, permissions });
            } catch {
              setError(t('generic_error'));
            }

            setSaving(false);
          }}
        >
          {t('role_save_button')}
          <span className="sr-only">{props.role.name}</span>
        </Button>
        {props.role.name !== 'member' && (
          <Button
            variant="destructive-ghost"
            size="sm"
            onClick={async () => {
              setError(null);

              try {
                await props.actions.remove(props.role.name);
              } catch {
                setError(t('generic_error'));
              }
            }}
          >
            {t('role_delete_button')}
            <span className="sr-only">{props.role.name}</span>
          </Button>
        )}
      </div>
    </Item>
  );
};

/**
 * Lists the roles an organization or a church defines and lets them be changed.
 *
 * Both levels hold a grant in the same shape, so one editor serves either:
 * the host passes the resources its apps declare and the calls that save them.
 * @param props Roles, resources and the calls behind the buttons.
 * @returns The roles section.
 */
export const RoleEditor = (props: {
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  actions: RoleActions;
}) => {
  const t = useTranslations('Organization');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  return (
    <section>
      <h2 className="text-heading-2 text-heading">{t('roles_heading')}</h2>
      <p className="mt-1 text-body-sm text-subtle-foreground">{t('roles_description')}</p>
      <ItemGroup className="mt-3">
        {props.roles.map((role) => (
          <RoleRow
            key={role.name}
            role={role}
            resources={props.resources}
            actions={props.actions}
          />
        ))}
        {props.roles.length === 0 && (
          <Item className="text-subtle-foreground">{t('no_roles')}</Item>
        )}
      </ItemGroup>
      <form
        data-unsaved={name.length > 0 || undefined}
        className="mt-5 grid gap-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);

          if (!/^[a-z0-9-]+$/u.test(name)) {
            setError(t('role_name_error'));
            return;
          }

          try {
            await props.actions.save({ name, permissions: {} });
            setName('');
          } catch {
            setError(t('role_name_reserved'));
          }
        }}
      >
        <Field label={t('role_name_label')} error={error ?? undefined}>
          <Input
            required
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </Field>
        <Button type="submit" className="justify-self-start">
          {t('role_add_button')}
        </Button>
      </form>
    </section>
  );
};
