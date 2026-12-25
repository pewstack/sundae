import type { PlannerResult, PlanTime, ResponseStatus, Warnings } from './index';

export type NotificationPreferences = {
  locale: string;
  email: boolean;
  reminders: boolean;
  changes: boolean;
  leaders: boolean;
  messages: boolean;
  chat: boolean;
};

export type CommunicationRule = {
  declines?: 'manual' | 'reopen' | 'notify' | 'refill';
  teamId: string;
  version: number;
  service: number;
  rehearsal: number;
  gap: number;
  requestText: string;
  reminderText: string;
  messageText: string;
};

export type DeviceSubscription = { endpoint: string; keys: { auth: string; p256dh: string } };
export type NoticeKind =
  | 'rescheduled'
  | 'reconfirm'
  | 'signup'
  | 'substitute'
  | 'covered'
  | 'passed'
  | 'replaced'
  | 'request'
  | 'reminder'
  | 'service'
  | 'rehearsal'
  | 'accepted'
  | 'declined'
  | 'unfilled'
  | 'unconfirmed'
  | 'publication'
  | 'cancellation'
  | 'message'
  | 'chat';

export type NoticeContent = {
  kind: NoticeKind;
  dates?: string[];
  venue?: string;
  duties?: { id: string; kind: PlanTime['kind']; start: string; minutes: number }[];
  name?: string;
  team?: string;
  body?: string;
  changes?: ('key' | 'arrival' | 'cue')[];
};

export type InboxEntry = NoticeContent & {
  id: string;
  createdAt: string;
  teamId?: string;
  planId?: string;
};

export type Communications = {
  inbox: InboxEntry[];
  preferences: NotificationPreferences;
  teams: {
    id: string;
    name: string;
    member: boolean;
    canReopen?: boolean;
    rule?: CommunicationRule;
  }[];
  deviceCount: number;
};

export type CommunicationChange =
  | { type: 'preferences'; preferences: NotificationPreferences }
  | { type: 'rule'; rule: CommunicationRule }
  | { type: 'subscribe'; device: DeviceSubscription }
  | { type: 'unsubscribe'; endpoint?: string }
  | { type: 'chat' | 'broadcast'; teamId: string; body: string; nonce: string };

export type CommunicationActions = {
  scheduler?: boolean;
  load: (teamId?: string) => Promise<Communications | null>;
  save: (change: CommunicationChange) => Promise<PlannerResult>;
  pushKey?: string;
  locales: readonly string[];
};

export type Mailing = {
  plans: { id: string; version: number }[];
  audience: 'request' | 'all' | Exclude<ResponseStatus, 'assigned'>;
  teamId?: string;
};

export type MailingReview = {
  fingerprint: string;
  recipients: (Warnings & { name: string; dates: string[] })[];
  template: string;
};

export type MailingActions = {
  scheduler?: boolean;
  preview: (input: Mailing) => Promise<MailingReview | null>;
  send: (
    input: Mailing & { fingerprint: string; body: string; nonce: string },
  ) => Promise<PlannerResult>;
};
