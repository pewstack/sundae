'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { InviteMemberValidation, OrganizationCreateValidation } from '@sundae/core/validations';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { authClient } from '@/libs/AuthClient';

export const OrganizationDashboard = () => {
  const t = useTranslations('Organization');
  const { data: organizations, refetch: refetchOrganizations } = authClient.useListOrganizations();
  const { data: activeOrganization, refetch: refetchActiveOrganization } =
    authClient.useActiveOrganization();
  const [createError, setCreateError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const createForm = useForm({
    resolver: zodResolver(OrganizationCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = createForm.handleSubmit(async (formData) => {
    setCreateError(null);
    const { error } = await authClient.organization.create(formData);

    if (error) {
      setCreateError(error.message ?? t('generic_error'));
      return;
    }

    // Keep the field refs: the React Compiler caches this form's JSX, so a
    // plain reset would drop them and later edits would never reach the form.
    createForm.reset(undefined, { keepFieldsRef: true });
    await Promise.all([refetchOrganizations(), refetchActiveOrganization()]);
  });

  const inviteForm = useForm({
    resolver: zodResolver(InviteMemberValidation),
    defaultValues: { email: '', role: 'member' as const },
  });

  const handleInvite = inviteForm.handleSubmit(async (formData) => {
    setInviteError(null);
    setInviteSuccess(null);
    const { error } = await authClient.organization.inviteMember(formData);

    if (error) {
      setInviteError(error.message ?? t('generic_error'));
      return;
    }

    // Keep the field refs, as above.
    inviteForm.reset(undefined, { keepFieldsRef: true });
    setInviteSuccess(t('invite_sent'));
    await refetchActiveOrganization();
  });

  const handleSetActive = async (organizationId: string) => {
    await authClient.organization.setActive({ organizationId });
    await refetchActiveOrganization();
  };

  const handleRemoveMember = async (memberIdOrEmail: string) => {
    await authClient.organization.removeMember({ memberIdOrEmail });
    await refetchActiveOrganization();
  };

  return (
    <div className="my-6 flex flex-col gap-8 lg:-ml-12">
      <section>
        <h2 className="text-lg font-bold text-gray-700">{t('organizations_heading')}</h2>
        <ul className="mt-2 flex flex-col gap-1">
          {organizations?.map((organization) => (
            <li key={organization.id} className="flex items-center gap-2 text-sm">
              <span>{organization.name}</span>
              {activeOrganization?.id === organization.id ? (
                <span className="text-xs text-green-600">{t('active_badge')}</span>
              ) : (
                <button
                  type="button"
                  className="text-xs text-blue-700 hover:underline"
                  onClick={async () => {
                    await handleSetActive(organization.id);
                  }}
                >
                  {t('set_active_button')}
                </button>
              )}
            </li>
          ))}
          {organizations?.length === 0 && (
            <li className="text-sm text-gray-500">{t('no_organizations')}</li>
          )}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-bold text-gray-700">{t('create_heading')}</h2>
        <form className="mt-2 flex max-w-sm flex-col gap-3" onSubmit={handleCreate}>
          <label className="text-sm font-bold text-gray-700" htmlFor="org-name">
            {t('name_label')}
            <input
              id="org-name"
              type="text"
              className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
              {...createForm.register('name')}
            />
          </label>
          <label className="text-sm font-bold text-gray-700" htmlFor="org-slug">
            {t('slug_label')}
            <input
              id="org-slug"
              type="text"
              className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
              {...createForm.register('slug')}
            />
          </label>
          {createError && <div className="text-xs text-red-500 italic">{createError}</div>}
          <button
            type="submit"
            className="self-start rounded-sm bg-blue-500 px-5 py-1 font-bold text-white hover:bg-blue-600 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden disabled:pointer-events-none disabled:opacity-50"
            disabled={createForm.formState.isSubmitting}
          >
            {t('create_button')}
          </button>
        </form>
      </section>

      {activeOrganization && (
        <section>
          <h2 className="text-lg font-bold text-gray-700">
            {t('members_heading', { organization: activeOrganization.name })}
          </h2>
          <ul className="mt-2 flex flex-col gap-1">
            {activeOrganization.members.map((member) => (
              <li key={member.id} className="flex items-center gap-2 text-sm">
                <span>{member.user.email}</span>
                <span className="text-xs text-gray-500">{member.role}</span>
                {member.role !== 'owner' && (
                  <button
                    type="button"
                    className="text-xs text-red-600 hover:underline"
                    onClick={async () => {
                      await handleRemoveMember(member.id);
                    }}
                  >
                    {t('remove_button')}
                  </button>
                )}
              </li>
            ))}
          </ul>

          <form className="mt-4 flex max-w-sm flex-col gap-3" onSubmit={handleInvite}>
            <label className="text-sm font-bold text-gray-700" htmlFor="invite-email">
              {t('invite_email_label')}
              <input
                id="invite-email"
                type="email"
                className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
                {...inviteForm.register('email')}
              />
            </label>
            <label className="text-sm font-bold text-gray-700" htmlFor="invite-role">
              {t('invite_role_label')}
              <select
                id="invite-role"
                className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
                {...inviteForm.register('role')}
              >
                <option value="member">{t('role_member')}</option>
                <option value="admin">{t('role_admin')}</option>
              </select>
            </label>
            {inviteError && <div className="text-xs text-red-500 italic">{inviteError}</div>}
            {inviteSuccess && <div className="text-xs text-green-600">{inviteSuccess}</div>}
            <button
              type="submit"
              className="self-start rounded-sm bg-blue-500 px-5 py-1 font-bold text-white hover:bg-blue-600 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden disabled:pointer-events-none disabled:opacity-50"
              disabled={inviteForm.formState.isSubmitting}
            >
              {t('invite_button')}
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
