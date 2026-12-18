'use client';

import { useTranslations } from 'next-intl';
import { setActiveChurchAction } from '@/libs/ChurchActions';

export const ChurchList = (props: {
  churches: { id: string; name: string; role: string }[];
  activeChurchId: string | null;
}) => {
  const t = useTranslations('Churches');

  return (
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
  );
};
