import { Alert } from '@sundae/design-system/components/alert';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Label } from '@sundae/design-system/components/label';
import { useTranslations } from 'use-intl';
import type { RescheduleReview, Warnings } from '../../contracts';
import { dateAtOffset } from '../../Schedule';
import { slotMinutes } from '../../Volunteers';
import { ResponseBadge, WarningLabels } from './TeamControls';

function DutySummary(props: {
  title: string;
  schedule: RescheduleReview['before'];
  ids: string[];
  warnings: Warnings;
}) {
  const t = useTranslations('Planner');
  const { schedule } = props;
  return (
    <div className="grid content-start gap-1">
      <strong>{props.title}</strong>
      <span>{[schedule.venue, schedule.timezone].filter(Boolean).join(' · ')}</span>
      {schedule.times
        .filter((time) => props.ids.includes(time.id))
        .map((time) => (
          <span key={time.id}>
            {t(time.kind)} · {dateAtOffset(schedule.date, time.dayOffset)} · {time.time} ·{' '}
            {t('minutes', { count: slotMinutes(time) })}
          </span>
        ))}
      <div className="flex flex-wrap gap-1 empty:hidden">
        <WarningLabels warnings={props.warnings} />
      </div>
    </div>
  );
}

export function ReschedulePreview(props: {
  review: RescheduleReview;
  reconfirm: boolean;
  onReconfirm: (value: boolean) => void;
}) {
  const t = useTranslations('Planner');
  const { positions, before, after } = props.review;
  return (
    <>
      <h3 id="planner-reschedule" tabIndex={-1} className="text-heading-3">
        {t('review_schedule')}
      </h3>
      <p className="text-body-sm">{t('reschedule_hint')}</p>
      <ul className="divide-y divide-border wrap-anywhere">
        {positions.map((entry) => (
          <li key={entry.id} className="grid gap-2 py-3 text-body-sm">
            <div className="flex flex-wrap items-center gap-2">
              <strong>
                {entry.volunteer || t('unnamed')} · {entry.name}
              </strong>
              <ResponseBadge status={entry.status} />
            </div>
            <div className="grid gap-3 @md:grid-cols-2">
              <DutySummary
                title={t('current_schedule')}
                schedule={before}
                ids={entry.before}
                warnings={entry.existing}
              />
              <DutySummary
                title={t('proposed_schedule')}
                schedule={after}
                ids={entry.after}
                warnings={entry.proposed}
              />
            </div>
            {entry.substitute && <Alert variant="warning">{t('reschedule_substitute')}</Alert>}
            {entry.blocked && <Alert variant="warning">{t('reschedule_blocked')}</Alert>}
          </li>
        ))}
      </ul>
      {positions.some((row) => row.status === 'accepted') && (
        <Label className="py-1">
          <Checkbox
            checked={props.reconfirm}
            onCheckedChange={(checked) => {
              props.onReconfirm(checked === true);
            }}
          />
          {t('request_reconfirmation')}
        </Label>
      )}
    </>
  );
}
