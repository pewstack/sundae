'use client';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@sundae/design-system/components/accordion';
import { Alert } from '@sundae/design-system/components/alert';
import { AppIcon } from '@sundae/design-system/components/app-icon';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { SettingsHeading, SettingsPage } from '@sundae/design-system/components/settings-page';
import { Status } from '@sundae/design-system/components/status';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import type { PermissionAction, PermissionSet } from '@sundae/libs/registry';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { RoleActions, RoleResource, RoleSummary } from '../../contracts';
import { administersOrganization, builtInOrganizationRoles } from '../../roles/OrganizationRoles';
import { RoleValidation } from '../../validations/RoleValidation';
import { useRoleLabel } from './MemberRole';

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
 * default member gains permissions; administrators have read-only controls since they
 * hold everything by definition.
 * @param props - Role, resources and the calls behind the buttons.
 * @returns A row for the role with a control per action.
 */
const RoleRow = (props: {
  role: RoleSummary;
  fixed: boolean;
  resources: readonly RoleResource[];
  actions: RoleActions;
}) => {
  const t = useTranslations('Organization');
  const [permissions, setPermissions] = useState(props.role.permissions);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed = (resource: RoleResource) =>
    resource.actions.some(
      (action) =>
        Boolean(permissions[resource.key]?.includes(action)) !==
        Boolean(props.role.permissions[resource.key]?.includes(action)),
    );
  const unsaved = props.resources.some(changed);
  const groups = [...Map.groupBy(props.resources, (resource) => resource.groupId)];
  const label = useRoleLabel();
  return (
    <div data-unsaved={unsaved || undefined} className="grid grid-cols-1 gap-3">
      <div>
        <h3 className="text-heading-3 text-heading">{label(props.role.name)}</h3>
        {props.role.name === 'member' && (
          <p className="text-body-sm text-subtle-foreground">{t('role_default_hint')}</p>
        )}
      </div>
      <Accordion type="multiple">
        {groups.map(([group, resources]) => {
          const actions = resources.flatMap((resource) =>
            resource.actions.map(
              (action) => props.fixed || permissions[resource.key]?.includes(action),
            ),
          );
          return (
            <AccordionItem value={group} key={group}>
              <AccordionTrigger>
                <span className="shrink-0 text-primary [&_svg]:size-5">
                  <AppIcon name={resources[0]?.icon} />
                </span>
                <span className="flex-1 text-heading-4">{resources[0]?.group}</span>
                {resources.some(changed) && (
                  <span
                    className="size-2 shrink-0 rounded-full bg-warning"
                    aria-label={t('unsaved')}
                  />
                )}
                <span className="text-caption text-subtle-foreground">
                  {t('granted', { count: actions.filter(Boolean).length, total: actions.length })}
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <div className="grid gap-3 sm:ps-7">
                  {resources.map((resource) => (
                    <div key={resource.key} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div className="min-w-0 flex-1 basis-52">
                        <p className="text-body-sm text-heading">{resource.title}</p>
                        <p className="text-caption text-subtle-foreground">
                          {resource.description}
                        </p>
                      </div>
                      {resource.actions.map((action) => {
                        const actionLabel =
                          action === 'read' ? t('permission_read') : t('permission_write');
                        return (
                          <Label key={action}>
                            <Checkbox
                              aria-label={`${actionLabel} ${resource.title}`}
                              disabled={props.fixed || saving}
                              checked={
                                props.fixed ||
                                (permissions[resource.key]?.includes(action) ?? false)
                              }
                              onCheckedChange={(checked) => {
                                setSaved(false);
                                setError(null);
                                setPermissions(
                                  toggle(permissions, resource.key, action, checked === true),
                                );
                              }}
                            />
                            {actionLabel}
                          </Label>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
      {error && <Alert variant="destructive">{error}</Alert>}
      {!props.fixed && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={!unsaved}
            loading={saving}
            onClick={async () => {
              setError(null);
              setSaving(true);

              try {
                await props.actions.save({ name: props.role.name, permissions });
                setSaved(true);
              } catch {
                setError(t('generic_error'));
              }

              setSaving(false);
            }}
          >
            {t('role_save_button')}
            <span className="sr-only">{props.role.name}</span>
          </Button>
          {unsaved && (
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setPermissions(props.role.permissions);
                setError(null);
              }}
            >
              {t('discard')}
            </Button>
          )}
          <output>
            {unsaved ? (
              <Status variant="warning">{t('unsaved')}</Status>
            ) : (
              saved && <Status variant="success">{t('saved')}</Status>
            )}
          </output>
          {props.role.name !== 'member' && (
            <Button
              variant="destructive-ghost"
              disabled={saving}
              className="ms-auto"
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
      )}
    </div>
  );
};

// Role names cannot contain underscores, so the tab never shadows a custom role.
const addRoleTab = 'add_role';

function AddRoleForm(props: {
  roles: RoleSummary[];
  save: RoleActions['save'];
  onCreated: (name: string) => void;
}) {
  const t = useTranslations('Organization');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  return (
    <form
      data-unsaved={name.length > 0 || undefined}
      className="grid max-w-lg grid-cols-1 gap-3"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);

        if (!RoleValidation.shape.name.safeParse(name).success) {
          setError(t('role_name_error'));
          return;
        }

        if (props.roles.some((role) => role.name === name)) {
          setError(t('role_name_reserved'));
          return;
        }
        setAdding(true);
        try {
          await props.save({ name, permissions: {} });
          props.onCreated(name);
          setName('');
        } catch {
          setError(t('generic_error'));
        }
        setAdding(false);
      }}
    >
      <Field
        label={t('role_name_label')}
        description={error ? undefined : t('role_name_error')}
        error={error ?? undefined}
      >
        <Input
          required
          disabled={adding}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
        />
      </Field>
      <Button type="submit" loading={adding} className="justify-self-start">
        {t('role_add_button')}
      </Button>
    </form>
  );
}

/**
 * Lists the roles an organization or a church defines and lets them be changed.
 *
 * Both levels hold a grant in the same shape, so one editor serves either:
 * the host passes the resources its apps declare and the calls that save them.
 * @param props - Roles, resources and the calls behind the buttons.
 * @returns The roles section.
 */
export const RoleEditor = (props: {
  standalone?: boolean;
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  actions: RoleActions;
}) => {
  const t = useTranslations('Organization');

  const roles = props.standalone
    ? [
        ...builtInOrganizationRoles.map(
          (builtIn) =>
            props.roles.find((role) => role.name === builtIn) ?? { name: builtIn, permissions: {} },
        ),
        ...props.roles.filter(
          (role) => !builtInOrganizationRoles.some((builtIn) => builtIn === role.name),
        ),
      ]
    : props.roles;
  const [selected, setSelected] = useState('member');
  const label = useRoleLabel();
  const current =
    selected === addRoleTab || roles.some((role) => role.name === selected)
      ? selected
      : (roles[0]?.name ?? addRoleTab);
  const content = (
    <>
      {props.standalone ? (
        <SettingsHeading title={t('roles_heading')} />
      ) : (
        <h2 className="text-heading-2 text-heading">{t('roles_heading')}</h2>
      )}
      <p className="text-body-sm text-subtle-foreground">{t('roles_description')}</p>
      <Tabs value={current} onValueChange={setSelected}>
        <TabsList className="max-w-full flex-wrap" aria-label={t('roles_heading')}>
          {roles.map((role) => (
            <TabsTrigger key={role.name} value={role.name}>
              {label(role.name)}
            </TabsTrigger>
          ))}
          <TabsTrigger value={addRoleTab}>
            <PlusIcon aria-hidden="true" className="size-4" />
            {t('role_add_button')}
          </TabsTrigger>
        </TabsList>
        {roles.map((role) => (
          <TabsContent
            key={role.name}
            value={role.name}
            forceMount
            className="data-[state=inactive]:hidden"
          >
            <RoleRow
              fixed={!!props.standalone && administersOrganization(role.name)}
              role={role}
              resources={props.resources}
              actions={props.actions}
            />
          </TabsContent>
        ))}
        <TabsContent value={addRoleTab} forceMount className="data-[state=inactive]:hidden">
          {!roles.length && <p className="mb-4 text-subtle-foreground">{t('no_roles')}</p>}
          <AddRoleForm roles={roles} save={props.actions.save} onCreated={setSelected} />
        </TabsContent>
      </Tabs>
    </>
  );
  return props.standalone ? (
    <SettingsPage>{content}</SettingsPage>
  ) : (
    <section className="grid grid-cols-1 gap-3">{content}</section>
  );
};
