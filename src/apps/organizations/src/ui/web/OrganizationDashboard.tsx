'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Item, ItemGroup, ItemTitle } from '@sundae/design-system/components/item';
import { Status } from '@sundae/design-system/components/status';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type {
  OrganizationActions,
  OrganizationSummary,
  RoleActions,
  RoleResource,
  RoleSummary,
} from '../../contracts';
import { OrganizationCreateValidation } from '../../validations/OrganizationCreateValidation';
import { RoleEditor } from './RoleEditor';

export const OrganizationDashboard = (props: {
  canManageRoles: boolean;
  organizations: OrganizationSummary[];
  activeOrganizationId: string | null;
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  actions: Pick<OrganizationActions, 'create' | 'setActive'>;
  roleActions: RoleActions;
}) => {
  const t = useTranslations('Organization');
  const [createError, setCreateError] = useState<string | null>(null);
  const createForm = useForm({
    resolver: zodResolver(OrganizationCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = createForm.handleSubmit(async (formData) => {
    setCreateError(null);
    const { error } = await props.actions.create(formData);

    if (error?.code === 'ORGANIZATION_ALREADY_EXISTS') {
      createForm.setError(
        'slug',
        { type: 'server', message: t('slug_taken') },
        { shouldFocus: true },
      );
      return;
    }
    if (error) {
      setCreateError(t('generic_error'));
      return;
    }

    // Keep the field refs: the React Compiler caches this form's JSX, so a
    // plain reset would drop them and later edits would never reach the form.
    createForm.reset(undefined, { keepFieldsRef: true });
  });

  const slugError = createForm.formState.errors.slug;

  return (
    <div className="mb-8 grid gap-8 wrap-anywhere">
      <section>
        <WorkspacePageHeader heading={t('organizations_heading')} />
        <ItemGroup className="mt-4">
          {props.organizations.map((organization) => (
            <Item key={organization.id}>
              <ItemTitle>{organization.name}</ItemTitle>
              {props.activeOrganizationId === organization.id ? (
                <Status variant="success">{t('active_badge')}</Status>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await props.actions.setActive(organization.id);
                  }}
                >
                  {t('set_active_button')}
                  <span className="sr-only">{organization.name}</span>
                </Button>
              )}
            </Item>
          ))}
          {props.organizations.length === 0 && (
            <Item className="text-subtle-foreground">{t('no_organizations')}</Item>
          )}
        </ItemGroup>
      </section>
      <section className="max-w-xl">
        <h2 className="text-heading-2 text-heading">{t('create_heading')}</h2>
        <form
          className="mt-5 grid gap-4"
          data-unsaved={createForm.formState.isDirty || undefined}
          noValidate
          onSubmit={handleCreate}
        >
          <Field
            label={t('name_label')}
            error={createForm.formState.errors.name && t('name_error')}
          >
            <Input required autoComplete="organization" {...createForm.register('name')} />
          </Field>
          <Field
            label={t('slug_label')}
            error={slugError?.type === 'server' ? slugError.message : slugError && t('slug_error')}
          >
            <Input required {...createForm.register('slug')} />
          </Field>
          {createError && <Alert variant="destructive">{createError}</Alert>}
          <Button
            type="submit"
            className="justify-self-start"
            loading={createForm.formState.isSubmitting}
          >
            {t('create_button')}
          </Button>
        </form>
      </section>
      {props.activeOrganizationId && props.canManageRoles && (
        <RoleEditor roles={props.roles} resources={props.resources} actions={props.roleActions} />
      )}
    </div>
  );
};
