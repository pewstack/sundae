import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'use-intl';
import type {
  CommunicationActions,
  CommunicationRule,
  Communications,
  InboxEntry,
  PlannerResult,
  PlannerView,
} from '../../contracts';

type CommunicationProps = {
  actions: CommunicationActions;
  data: Communications;
};

type Props = CommunicationProps & {
  onPlan: (view: PlannerView) => void;
};

function useSave() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PlannerResult>();
  const t = useTranslations('Planner');
  async function submit(action: Promise<PlannerResult>) {
    setBusy(true);
    setResult(undefined);
    const outcome = await action.catch(() => 'failed' as const);
    setResult(outcome);
    setBusy(false);
    return outcome === 'ok';
  }
  const status =
    result === 'ok' ? (
      <output>{t('comm_saved')}</output>
    ) : (
      result && <Alert variant="destructive">{t(result)}</Alert>
    );
  return { busy, status, submit };
}

export function NotificationSettings(
  props: CommunicationProps & { onPush?: (enable: boolean) => Promise<PlannerResult> },
) {
  const t = useTranslations('Planner');
  const locale = useLocale();
  const [preferences, setPreferences] = useState(props.data.preferences);
  const { busy, status, submit } = useSave();
  const labels = new Intl.DisplayNames(locale, { type: 'language' });
  const push = props.onPush;
  return (
    <fieldset disabled={busy} className="grid max-w-lg min-w-0 gap-3 pt-3">
      <p>{t('preference_hint')}</p>
      <Field label={t('mail_language')}>
        <NativeSelect
          value={preferences.locale}
          onChange={(event) => {
            setPreferences({ ...preferences, locale: event.target.value });
          }}
        >
          {props.actions.locales.map((id) => (
            <NativeSelectOption key={id} value={id}>
              {labels.of(id)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {(['email', 'reminders', 'changes', 'leaders', 'messages', 'chat'] as const).map((field) => (
        <Label key={field}>
          <Checkbox
            checked={preferences[field]}
            onCheckedChange={(next) => {
              setPreferences({ ...preferences, [field]: next === true });
            }}
          />
          {t(`pref_${field}`)}
        </Label>
      ))}
      <Button
        onClick={() => {
          void submit(props.actions.save({ type: 'preferences', preferences }));
        }}
      >
        {t('save_changes')}
      </Button>
      {push && (
        <>
          <p>{t('push_hint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                void submit(push(true));
              }}
            >
              {t('enable_push')}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                void submit(push(false));
              }}
            >
              {t('disable_push')}
            </Button>
          </div>
        </>
      )}
      {props.data.deviceCount > 0 && (
        <Button
          variant="ghost"
          onClick={() => {
            void submit(props.actions.save({ type: 'unsubscribe' }));
          }}
        >
          {t('forget_devices', { count: props.data.deviceCount })}
        </Button>
      )}
      {status}
    </fieldset>
  );
}

function Rules(props: {
  canReopen?: boolean;
  initial: CommunicationRule;
  actions: CommunicationActions;
}) {
  const [rule, setRule] = useState(props.initial);
  const t = useTranslations('Planner');
  const { busy, status, submit } = useSave();
  return (
    <details>
      <summary className="min-h-control cursor-pointer content-center text-label text-primary">
        {t('automation')}
      </summary>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await submit(props.actions.save({ type: 'rule', rule }))) {
            setRule({ ...rule, version: rule.version + 1 });
          }
        }}
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-3 pt-3">
          {props.canReopen && (
            <Field
              label={t('decline_policy')}
              description={rule.declines === 'refill' ? t('refill_hint') : undefined}
            >
              <NativeSelect
                value={rule.declines ?? 'manual'}
                onChange={(event) => {
                  const declines = event.target.value;
                  if (
                    declines === 'manual' ||
                    declines === 'reopen' ||
                    declines === 'notify' ||
                    declines === 'refill'
                  ) {
                    setRule({ ...rule, declines });
                  }
                }}
              >
                <NativeSelectOption value="manual">{t('decline_manual')}</NativeSelectOption>
                <NativeSelectOption value="reopen">{t('decline_reopen')}</NativeSelectOption>
                <NativeSelectOption value="notify">{t('decline_notify')}</NativeSelectOption>
                <NativeSelectOption value="refill">{t('decline_refill')}</NativeSelectOption>
              </NativeSelect>
            </Field>
          )}
          <p>{t('automation_hint')}</p>
          {(['service', 'rehearsal', 'gap'] as const).map((key) => (
            <Field key={key} label={t(`minutes_${key}`)}>
              <Input
                type="number"
                min={0}
                max={10_080}
                required
                defaultValue={rule[key]}
                onChange={(event) => {
                  setRule({ ...rule, [key]: event.target.valueAsNumber });
                }}
              />
            </Field>
          ))}
          {(['requestText', 'reminderText', 'messageText'] as const).map((key) => (
            <Field key={key} label={t(`template_${key}`)}>
              <Textarea
                value={rule[key]}
                rows={2}
                maxLength={1200}
                onChange={(event) => {
                  setRule({ ...rule, [key]: event.target.value });
                }}
              />
            </Field>
          ))}
          <Button type="submit">{t('save_changes')}</Button>
          {status}
        </fieldset>
      </form>
    </details>
  );
}

function Entries(props: { entries: InboxEntry[]; onPlan: Props['onPlan'] }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  return props.entries.length ? (
    <ul className="max-h-80 divide-y divide-border overflow-auto">
      {props.entries.map((entry) => {
        const leader = ['accepted', 'declined', 'replaced', 'unfilled', 'unconfirmed'].includes(
          entry.kind,
        );
        const { planId } = entry;
        return (
          <li key={entry.id} className="grid gap-1 py-2">
            <time className="text-caption text-subtle-foreground" dateTime={entry.createdAt}>
              {format.dateTime(new Date(entry.createdAt), {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </time>
            <strong>{t(`notice_${entry.kind}`)}</strong>
            <span>
              {[entry.name, entry.team, entry.venue, entry.dates?.join(', ')]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {entry.duties?.map((duty) => (
              <span key={duty.id}>
                {t(duty.kind)} · {duty.start} · {t('minutes', { count: duty.minutes })}
              </span>
            ))}
            {entry.changes?.length ? (
              <span>
                {entry.changes.map((key) => t(key === 'key' ? 'song_key' : key)).join(' · ')}
              </span>
            ) : null}
            {entry.body && <p className="whitespace-pre-wrap">{entry.body}</p>}
            {planId && (leader || entry.kind === 'publication') && (
              <Button
                className="justify-self-start"
                variant="link"
                onClick={() => {
                  props.onPlan({
                    tab: 'upcoming',
                    page: 0,
                    plan: planId,
                    ...(leader ? { panel: 'teams' as const } : { published: true }),
                  });
                }}
              >
                {t(leader ? 'teams_tab' : 'view_published')}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  ) : (
    <p>{t('empty_inbox')}</p>
  );
}

function TeamMessages(props: Props & { team: Communications['teams'][number] }) {
  const t = useTranslations('Planner');
  const { team, actions } = props;
  const [body, setBody] = useState('');
  const [broadcast, setBroadcast] = useState(!team.member);
  const [thread, setThread] = useState<InboxEntry[]>();
  const [nonce, setNonce] = useState<string>();
  const { busy, status, submit } = useSave();
  const chat = !broadcast && team.member;
  const recent = props.data.inbox.filter((item) => item.teamId === team.id && item.kind === 'chat');
  const posts =
    thread && (thread[0]?.createdAt ?? '') >= (recent[0]?.createdAt ?? '') ? thread : recent;
  async function refresh() {
    const current = await actions.load(team.id).catch(() => null);
    setThread(current?.inbox);
  }
  async function send() {
    const id = nonce ?? crypto.randomUUID();
    setNonce(id);
    if (
      await submit(
        actions.save({ type: chat ? 'chat' : 'broadcast', body, teamId: team.id, nonce: id }),
      )
    ) {
      setBody('');
      setNonce(undefined);
      if (chat) {
        await refresh();
      }
    }
  }
  return (
    <div className="grid min-w-0 gap-3">
      {team.id && (
        <fieldset disabled={busy} className="grid min-w-0 gap-2">
          {team.rule && team.member && (
            <Label>
              <Checkbox
                checked={broadcast}
                onCheckedChange={(value) => {
                  setBroadcast(value === true);
                  setBody('');
                  setNonce(undefined);
                }}
              />
              {t('broadcast')}
            </Label>
          )}
          {chat && (
            <>
              <Entries entries={posts} onPlan={props.onPlan} />
              <Button variant="outline" onClick={refresh}>
                {t('refresh_chat')}
              </Button>
            </>
          )}
          <Field label={t(chat ? 'notice_chat' : 'broadcast')}>
            <Textarea
              maxLength={1200}
              value={body}
              rows={3}
              onChange={(event) => {
                setBody(event.target.value);
                setNonce(undefined);
              }}
            />
          </Field>
          {broadcast && team.rule?.messageText && (
            <Button
              variant="outline"
              onClick={() => {
                setBody(team.rule?.messageText ?? '');
              }}
            >
              {t('use_message')}
            </Button>
          )}
          <Button disabled={!body.trim()} onClick={send}>
            {t(chat ? 'post_chat' : 'send_mail')}
          </Button>
          {status}
        </fieldset>
      )}
      {team.rule && <Rules canReopen={team.canReopen} initial={team.rule} actions={actions} />}
    </div>
  );
}

export function CommunicationPanel(props: Props) {
  const t = useTranslations('Planner');
  const { teams, inbox } = props.data;
  const [selected, setSelected] = useState(teams.find((team) => team.member)?.id);
  const team = teams.find((row) => row.id === selected) ?? teams[0];
  return (
    <section className="grid min-w-0 gap-1 border-t border-border pt-4 text-body-sm @2xl:border-0 @2xl:pt-0">
      <h2 className="text-heading-3 text-heading">{t('communications')}</h2>
      <details>
        <summary className="min-h-control cursor-pointer content-center text-label text-primary">
          {t('inbox_count', { count: inbox.length })}
        </summary>
        <Entries entries={inbox} onPlan={props.onPlan} />
      </details>
      {team && (
        <details>
          <summary className="min-h-control cursor-pointer content-center text-label text-primary">
            {t('team_messaging')}
          </summary>
          <div className="grid min-w-0 gap-3 pt-3">
            <Field label={t('position_group')}>
              <NativeSelect
                value={team.id}
                onChange={(event) => {
                  setSelected(event.target.value);
                }}
              >
                {teams.map((row) => (
                  <NativeSelectOption key={row.id} value={row.id}>
                    {row.name || t('custom_positions')}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <TeamMessages key={team.id} {...props} team={team} />
          </div>
        </details>
      )}
      {props.actions.scheduler === false &&
        (teams.some((row) => row.rule) ? (
          <Alert variant="warning">{t('scheduler_off')}</Alert>
        ) : (
          <p role="status" className="text-subtle-foreground">
            {t('reminders_paused')}
          </p>
        ))}
    </section>
  );
}
