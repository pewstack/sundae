import type { AppRuntime } from '@sundae/libs/registry';
import { getTranslations } from 'next-intl/server';
import { CounterForm } from './CounterForm';
import { CurrentCount } from './CurrentCount';

export const CounterPage = async (props: { runtime: AppRuntime }) => {
  const t = await getTranslations('Counter');

  return (
    <>
      <h1 className="mb-2 text-heading-1 text-heading">{t('name')}</h1>
      <CounterForm />
      <div className="mt-3">
        <CurrentCount runtime={props.runtime} />
      </div>
    </>
  );
};
