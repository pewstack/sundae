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
import { PrinterIcon, Share2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Plan } from '../../contracts';
import { chronological, slotClock } from '../../Schedule';

type Verify = () => Promise<boolean>;

function ShareDialog(props: { message: string; getLink: () => string; onVerify: Verify }) {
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

export function SharePlan(props: {
  plan: Plan;
  serviceName?: string;
  getLink: () => string;
  onVerify: Verify;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan } = props;
  const message = [
    [plan.cancelled && t('cancelled'), plan.title || props.serviceName].filter(Boolean).join(' · '),
    [
      format.dateTime(new Date(plan.date), { dateStyle: 'long', timeZone: 'UTC' }),
      ...chronological(plan.times)
        .filter((slot) => slot.kind === 'service')
        .map((slot) => slotClock(slot, plan.date)),
      plan.timezone.replaceAll('_', ' '),
      plan.venue,
    ]
      .filter(Boolean)
      .join(' · '),
  ].join('\n');
  return <ShareDialog getLink={props.getLink} onVerify={props.onVerify} message={message} />;
}
