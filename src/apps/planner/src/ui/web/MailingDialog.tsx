import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { ArrowRightIcon, SendIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { hasWarnings } from '../../Availability';
import type { Mailing, MailingActions, MailingReview, PlannerResult } from '../../contracts';

type Choice = Mailing['plans'][number] & { date: string; title: string };
type Props = {
  teams?: { id: string; name: string }[];
  actions: MailingActions;
  plans: Choice[];
  custom: boolean;
  reviewRequests?: boolean;
};

function Recipients(props: { review: MailingReview }) {
  const t = useTranslations('Planner');
  return (
    <section className="grid gap-1">
      <strong>{t('recipient_count', { count: props.review.recipients.length })}</strong>
      <ul className="max-h-48 divide-y divide-border overflow-auto">
        {props.review.recipients.map((row, index) => (
          <li key={`${row.name}.${index}`} className="grid gap-1 py-2">
            <span className="text-label">{row.name || t('unnamed')}</span>
            <span>{row.dates.join(' · ')}</span>
            {row.preferences?.map((key) => (
              <Alert key={key} variant="warning">
                {t(key)}
              </Alert>
            ))}
            {row.overlap && <Alert variant="warning">{t('overlap')}</Alert>}
            {row.unavailable && <Alert variant="warning">{t('date_conflict')}</Alert>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const audiences = ['request', 'all', 'pending', 'accepted', 'declined'] as const;

function Composer(props: Props) {
  const t = useTranslations('Planner');
  const [selected, setSelected] = useState(props.plans.slice(0, 24).map((row) => row.id));
  const [audience, setAudience] = useState<Mailing['audience']>('request');
  const [team, setTeam] = useState('*');
  const { teams = [] } = props;
  const [preview, setPreview] = useState<{
    review: MailingReview;
    input: Mailing;
    nonce: string;
  }>();
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [result, setResult] = useState<PlannerResult>();
  const warnings = preview?.review.recipients.some(hasWarnings);
  if (result === 'ok') {
    return <output>{t(props.actions.scheduler === false ? 'inbox_only' : 'mail_queued')}</output>;
  }

  async function review() {
    setBusy(true);
    setResult(undefined);
    setReviewed(false);
    const input = {
      audience,
      teamId: team === '*' ? undefined : team,
      plans: props.plans
        .filter((row) => selected.includes(row.id))
        .map(({ id, version }) => ({ id, version })),
    };
    const next = await props.actions.preview(input).catch(() => null);
    if (next) {
      setPreview({ review: next, input, nonce: crypto.randomUUID() });
      setBody(next.template);
    } else {
      setResult('conflict');
    }
    setBusy(false);
  }

  async function send() {
    if (!preview || busy) {
      return;
    }
    setBusy(true);
    const { input, nonce, review: reviewedMail } = preview;
    setResult(
      await props.actions
        .send({ ...input, nonce, body, fingerprint: reviewedMail.fingerprint })
        .catch(() => 'failed' as const),
    );
    setBusy(false);
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <Field label={t('mail_audience')}>
        <NativeSelect
          value={audience}
          onChange={(event) => {
            setAudience(audiences.find((key) => key === event.target.value) ?? 'request');
            setPreview(undefined);
          }}
        >
          {audiences.map((key) => (
            <NativeSelectOption key={key} value={key}>
              {t(`mail_${key}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {(teams.length > 0 || props.custom) && (
        <Field label={t('position_group')}>
          <NativeSelect
            value={team}
            onChange={(event) => {
              setTeam(event.target.value);
              setPreview(undefined);
            }}
          >
            <NativeSelectOption value="*">{t('all')}</NativeSelectOption>
            {props.custom && (
              <NativeSelectOption value="">{t('custom_positions')}</NativeSelectOption>
            )}
            {teams.map((row) => (
              <NativeSelectOption key={row.id} value={row.id}>
                {row.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {!preview && (
        <>
          <div className="grid max-h-56 gap-2 overflow-auto p-1">
            {props.plans.map((row) => (
              <Label key={row.id} className="py-1">
                <Checkbox
                  checked={selected.includes(row.id)}
                  disabled={!selected.includes(row.id) && selected.length >= 24}
                  onCheckedChange={(checked) => {
                    setSelected(
                      checked ? [...selected, row.id] : selected.filter((id) => id !== row.id),
                    );
                  }}
                />
                {row.date} · {row.title}
              </Label>
            ))}
          </div>
          <Button disabled={!selected.length} loading={busy} onClick={review}>
            {t('review_recipients')}
          </Button>
        </>
      )}
      {preview && (
        <>
          <Recipients review={preview.review} />
          {preview.review.recipients.length > 0 && (
            <Field label={t(audience === 'request' ? 'request_note' : 'member_message')}>
              <Textarea
                maxLength={1200}
                rows={3}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                }}
              />
            </Field>
          )}
          {warnings && audience === 'request' && (
            <Label>
              <Checkbox
                checked={reviewed}
                onCheckedChange={(value) => {
                  setReviewed(value === true);
                }}
              />
              {t('review_conflicts')}
            </Label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setPreview(undefined);
              }}
            >
              {t('select_plan')}
            </Button>
            <Button
              loading={busy}
              disabled={
                !preview.review.recipients.length ||
                (audience === 'request' ? warnings && !reviewed : !body.trim())
              }
              onClick={send}
            >
              {t('send_mail')}
            </Button>
          </div>
        </>
      )}
      {result && <Alert variant="destructive">{t(result)}</Alert>}
    </fieldset>
  );
}

export function MailingDialog(props: Props) {
  const t = useTranslations('Planner');
  return (
    <Dialog>
      <DialogTrigger asChild>
        {props.reviewRequests ? (
          <Button>
            {t('review_requests')}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button
            variant="outline"
            className="@max-xl/overview:size-11 @max-xl/overview:shrink-0 @max-xl/overview:p-0"
            aria-label={t('bulk_send')}
            title={t('bulk_send')}
          >
            <SendIcon aria-hidden="true" />
            <span className="@max-xl/overview:hidden">{t('bulk_send')}</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{t('bulk_send')}</DialogTitle>
          <DialogDescription>{t('bulk_hint')}</DialogDescription>
        </DialogHeader>
        {props.actions.scheduler === false && <Alert variant="warning">{t('scheduler_off')}</Alert>}
        <Composer {...props} />
      </DialogContent>
    </Dialog>
  );
}
