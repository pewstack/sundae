import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Textarea } from '@sundae/design-system/components/textarea';
import { CheckIcon, PrinterIcon, Share2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Plan, PlanDifference, PlannerActions, Publication } from '../../contracts';
import { ChangeDialog } from './ChangeDialog';

function useSummary(changes: PlanDifference[]) {
  const t = useTranslations('Planner');
  return changes.map((change) => {
    if (change.kind === 'details') {
      return t('details_changed', { fields: change.fields.map((field) => t(field)).join(', ') });
    }
    if ('position' in change) {
      const values = { position: change.position, title: change.title || t('placeholder') };
      if (change.kind === 'key_changed') {
        return t('key_changed', {
          ...values,
          from: change.from || t('no_key'),
          to: change.to || t('no_key'),
        });
      }
      return t(change.kind, values);
    }
    return t(change.kind);
  });
}

function Summary(props: { lines: string[]; heading: string }) {
  return (
    <section className="grid gap-1 border-s-2 border-primary ps-3 text-body-sm">
      <h3 className="text-label text-primary">{props.heading}</h3>
      <ul className="grid list-disc gap-0.5 ps-4">
        {props.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

export function PublicationInfo(props: { publication: Publication; timezone: string }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { author, publishedAt } = props.publication;
  return (
    <p className="text-caption text-subtle-foreground">
      <time dateTime={publishedAt}>
        {t('published_by', {
          author,
          date: format.dateTime(new Date(publishedAt), {
            timeZone: props.timezone,
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            timeZoneName: 'short',
          }),
        })}
      </time>
    </p>
  );
}

export function Review(props: {
  plan: Plan;
  serviceTypeVersion: number;
  changes: PlanDifference[];
  canPublish: boolean;
  needsSongsAccess: boolean;
  onSave: PlannerActions['change'];
  onClose: () => void;
}) {
  const t = useTranslations('Planner');
  const lines = useSummary(props.changes);
  const { id, version, cancelled, archived } = props.plan;
  const label = t(props.changes[0]?.kind === 'first' ? 'publish' : 'republish');
  const canPublish =
    props.canPublish && !props.needsSongsAccess && !cancelled && !archived && lines.length > 0;
  return (
    <section
      id="planner-review"
      tabIndex={-1}
      aria-label={t('review')}
      className="grid gap-3 print:hidden"
    >
      <Summary lines={lines.length ? lines : [t('unchanged')]} heading={t('review')} />
      {props.needsSongsAccess ? (
        <Alert variant="warning">{t('songs_review_required')}</Alert>
      ) : (
        <p className="text-body-sm text-subtle-foreground">{t('publish_hint')}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={props.onClose}>
          {t('back_to_draft')}
        </Button>
        {canPublish && (
          <ChangeDialog
            title={label}
            hint={t('publish_hint')}
            create={() => ({
              type: 'publish',
              id,
              version,
              serviceTypeVersion: props.serviceTypeVersion,
              reviewedLeaders: props.plan.order.items
                .filter((item) => item.positionId ?? item.memberId)
                .map((item) => item.leader),
            })}
            onSave={props.onSave}
          >
            <Button>
              <CheckIcon aria-hidden="true" />
              {label}
            </Button>
          </ChangeDialog>
        )}
      </div>
    </section>
  );
}

type Verify = () => Promise<boolean>;

function SharePlan(props: { message: string; getLink: () => string; onVerify: Verify }) {
  const t = useTranslations('Planner');
  const [link, setLink] = useState('');
  const [result, setResult] = useState<'copied' | 'copy_manually'>();
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const message = [props.message, link].join('\n');

  async function copy(value: string) {
    setBusy(true);
    if (await props.onVerify()) {
      try {
        await navigator.clipboard.writeText(value);
        setResult('copied');
      } catch {
        setResult('copy_manually');
        const text = field.current;
        if (text) {
          text.focus();
          text.setSelectionRange(message.length - value.length, message.length);
        }
      }
    } else {
      setLink('');
    }
    setBusy(false);
  }

  return (
    <Dialog
      open={Boolean(link)}
      onOpenChange={async (open) => {
        if (!open) {
          setLink('');
          return;
        }
        setBusy(true);
        setResult(undefined);
        if (await props.onVerify()) {
          setLink(props.getLink());
        }
        setBusy(false);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" loading={busy}>
          <Share2Icon aria-hidden="true" />
          {t('share')}
        </Button>
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{t('share')}</DialogTitle>
          <DialogDescription>{t('share_hint')}</DialogDescription>
        </DialogHeader>
        <Field label={t('member_message')}>
          <Textarea ref={field} readOnly rows={7} value={message} />
        </Field>
        {result && <output>{t(result)}</output>}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('close')}</Button>
          </DialogClose>
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              await copy(link);
            }}
          >
            {t('copy_link')}
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              await copy(message);
            }}
          >
            {t('copy_summary')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PrintOrder(props: { onVerify: Verify }) {
  const t = useTranslations('Planner');
  const print = useRef<HTMLButtonElement>(null);
  return (
    <Button
      variant="outline"
      size="icon"
      ref={print}
      title={t('print')}
      aria-label={t('print')}
      onClick={async () => {
        if ((await props.onVerify()) && print.current) {
          window.print();
        }
      }}
    >
      <PrinterIcon aria-hidden="true" />
    </Button>
  );
}

export function MemberTools(props: {
  plan: Plan;
  publication: Publication;
  getLink: () => string;
  onVerify: Verify;
  onEdit?: () => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, publication } = props;
  const lines = useSummary(publication.changes);
  const message = [
    [plan.cancelled && t('cancelled'), plan.title || publication.serviceName]
      .filter(Boolean)
      .join(' · '),
    [
      format.dateTime(new Date(plan.date), { dateStyle: 'long', timeZone: 'UTC' }),
      ...plan.times.filter((slot) => slot.kind === 'service').map((slot) => slot.time),
      plan.timezone.replaceAll('_', ' '),
      plan.venue,
    ]
      .filter(Boolean)
      .join(' · '),
    ...lines,
  ].join('\n');
  return (
    <>
      <div className="flex flex-wrap gap-2 print:hidden">
        <SharePlan getLink={props.getLink} onVerify={props.onVerify} message={message} />
        {props.onEdit && (
          <Button variant="ghost" onClick={props.onEdit}>
            {t('open_draft')}
          </Button>
        )}
      </div>
      {publication.changes[0]?.kind !== 'first' && (
        <Summary lines={lines} heading={t('latest_changes')} />
      )}
    </>
  );
}
