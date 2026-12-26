import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Duty, SubstituteAction } from '../../contracts';
import type { useScheduleChange } from './TeamControls';

export function Substitutes(props: {
  duty: Duty;
  onSubstitutes?: SubstituteAction;
  save: ReturnType<typeof useScheduleChange>;
}) {
  const t = useTranslations('Planner');
  const { duty, onSubstitutes, save } = props;
  const [results, setResults] = useState<Awaited<ReturnType<SubstituteAction>>>();
  const [loading, setLoading] = useState(false);
  const [choice, setChoice] = useState('');
  const target = { id: duty.id, requestId: duty.requestId };
  const offerId = duty.pendingSubstitute;
  if (offerId) {
    return (
      <div className="grid justify-items-start gap-2">
        <p className="text-body-sm">{t('cover_pending')}</p>
        <Button
          variant="outline"
          disabled={save.busy}
          onClick={() => {
            void save.submit({ type: 'cancelSubstitute', ...target, offerId });
          }}
        >
          {t('cancel_cover')}
        </Button>
      </div>
    );
  }
  if (!onSubstitutes || !duty.canFindSubstitute) {
    return null;
  }
  return (
    <fieldset className="grid min-w-0 gap-2" disabled={save.busy || loading}>
      <Button
        variant="outline"
        className="min-h-11 border-primary text-button-lg text-primary"
        loading={loading}
        onClick={async () => {
          setLoading(true);
          setChoice('');
          setResults(await onSubstitutes(target).catch(() => null));
          setLoading(false);
        }}
      >
        {t('find_cover')}
      </Button>
      {results === null && <Alert variant="warning">{t('schedule_changed')}</Alert>}
      {results &&
        (results.people.length ? (
          <>
            <Field label={t('suggested_replacements')} className="w-full">
              <NativeSelect
                value={choice}
                onChange={(event) => {
                  setChoice(event.target.value);
                }}
              >
                <NativeSelectOption value="">{t('find_volunteer')}</NativeSelectOption>
                {results.people.map((person) => (
                  <NativeSelectOption key={person.key} value={person.key}>
                    {person.name || t('unnamed')}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <p className="text-body-sm text-subtle-foreground">{t('cover_hint')}</p>
            <Button
              disabled={!choice}
              onClick={() => {
                void save.submit({
                  type: 'askSubstitute',
                  ...target,
                  version: results.version,
                  key: choice,
                });
              }}
            >
              {t('ask_cover')}
            </Button>
          </>
        ) : (
          <output>{t('no_candidates')}</output>
        ))}
    </fieldset>
  );
}
