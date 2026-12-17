'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChurchCreateValidation } from '@sundae/core/validations';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { appCatalog } from '@/libs/Apps';
import {
  createChurchAction,
  setActiveChurchAction,
  setChurchAppAction,
} from '@/libs/ChurchActions';

type CatalogApp = (typeof appCatalog)['apps'][number];

type ChurchDashboardProps = {
  churches: { id: string; name: string; role: string }[];
  activeChurchId: string | null;
  canManage: boolean;
  hasOrganization: boolean;
  apps: (Pick<CatalogApp, 'id' | 'nameTransKey' | 'descriptionTransKey'> & { enabled: boolean })[];
};

export const ChurchDashboard = (props: ChurchDashboardProps) => {
  const t = useTranslations('Churches');
  const tApp = useTranslations();
  const [error, setError] = useState<string | null>(null);

  const createForm = useForm({
    resolver: zodResolver(ChurchCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = createForm.handleSubmit(async (formData) => {
    setError(null);

    try {
      await createChurchAction(formData);
      createForm.reset();
    } catch {
      setError(t('generic_error'));
    }
  });

  return (
    <div className="my-6 flex flex-col gap-8 lg:-ml-12">
      <section>
        <h2 className="text-lg font-bold text-gray-700">{t('churches_heading')}</h2>
        <ul className="mt-2 flex flex-col gap-1">
          {props.churches.map((church) => (
            <li key={church.id} className="flex items-center gap-2 text-sm">
              <span>{church.name}</span>
              <span className="text-xs text-gray-500">{church.role}</span>
              {props.activeChurchId === church.id ? (
                <span className="text-xs text-green-600">{t('active_badge')}</span>
              ) : (
                <button
                  type="button"
                  className="text-xs text-blue-700 hover:underline"
                  onClick={async () => {
                    await setActiveChurchAction(church.id);
                  }}
                >
                  {t('set_active_button')}
                </button>
              )}
            </li>
          ))}
          {props.churches.length === 0 && (
            <li className="text-sm text-gray-500">{t('no_churches')}</li>
          )}
        </ul>
      </section>

      {props.hasOrganization ? (
        <section>
          <h2 className="text-lg font-bold text-gray-700">{t('create_heading')}</h2>
          <form className="mt-2 flex max-w-sm flex-col gap-3" onSubmit={handleCreate}>
            <label className="text-sm font-bold text-gray-700" htmlFor="church-name">
              {t('name_label')}
              <input
                id="church-name"
                type="text"
                className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
                {...createForm.register('name')}
              />
            </label>
            <label className="text-sm font-bold text-gray-700" htmlFor="church-slug">
              {t('slug_label')}
              <input
                id="church-slug"
                type="text"
                className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
                {...createForm.register('slug')}
              />
            </label>
            {error && <div className="text-xs text-red-500 italic">{error}</div>}
            <button
              type="submit"
              className="self-start rounded-sm bg-blue-500 px-5 py-1 font-bold text-white hover:bg-blue-600 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden disabled:pointer-events-none disabled:opacity-50"
              disabled={createForm.formState.isSubmitting}
            >
              {t('create_button')}
            </button>
          </form>
        </section>
      ) : (
        <p className="text-sm text-gray-500">{t('no_organization')}</p>
      )}

      {props.activeChurchId && (
        <section>
          <h2 className="text-lg font-bold text-gray-700">{t('apps_heading')}</h2>
          <p className="mt-1 text-sm text-gray-500">{t('apps_description')}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {props.apps.map((app) => (
              <li key={app.id} className="flex items-center gap-3 text-sm">
                <span className="font-bold text-gray-700">{tApp(app.nameTransKey)}</span>
                <span className="text-xs text-gray-500">{tApp(app.descriptionTransKey)}</span>
                {props.canManage && (
                  <button
                    type="button"
                    className="text-xs text-blue-700 hover:underline"
                    onClick={async () => {
                      setError(null);

                      try {
                        await setChurchAppAction({ appId: app.id, enabled: !app.enabled });
                      } catch {
                        setError(t('generic_error'));
                      }
                    }}
                  >
                    {app.enabled ? t('disable_button') : t('enable_button')}
                  </button>
                )}
                <span className={app.enabled ? 'text-xs text-green-600' : 'text-xs text-gray-400'}>
                  {app.enabled ? t('app_enabled') : t('app_disabled')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
