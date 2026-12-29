import * as z from 'zod';
import type { CommunicationChange, Mailing } from '../contracts';

const text = z
  .string()
  .max(1200)
  .trim()
  .refine((value) => !value.includes('\0') && value.isWellFormed());
const teamId = z.uuid().or(z.literal(''));
const minutes = z.int().min(0).max(10_080);

export const mailingSchema = z.strictObject({
  plans: z
    .array(z.strictObject({ id: z.uuid(), version: z.int32().positive() }))
    .min(1)
    .max(24),
  audience: z.enum(['request', 'pending', 'accepted', 'declined', 'all']),
  teamId: teamId.optional(),
}) satisfies z.ZodType<Mailing>;

export const sendSchema = mailingSchema
  .extend({
    nonce: z.uuid(),
    fingerprint: z.string().length(64),
    body: text,
  })
  .refine((input) => input.audience === 'request' || input.body.length > 0);

// Never let a browser choose an arbitrary destination for the server transport.
export const pushEndpoint = z
  .string()
  .max(1800)
  .refine((value) => {
    if (!URL.canParse(value)) {
      return false;
    }
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      url.href === value &&
      url.pathname.length > 1 &&
      /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|(?:[a-z0-9-]+\.)?push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?notify\.windows\.com)$/u.test(
        url.hostname,
      )
    );
  });

export const communicationSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('rule'),
    rule: z.strictObject({
      teamId,
      version: z.int32().nonnegative(),
      service: minutes,
      rehearsal: minutes,
      gap: minutes,
      declines: z.enum(['manual', 'reopen', 'notify', 'refill']).optional(),
      requestText: text,
      reminderText: text,
      messageText: text,
    }),
  }),
  z.strictObject({
    type: z.literal('preferences'),
    preferences: z.strictObject({
      locale: z.enum(['en', 'fr', 'ru', 'sv']),
      email: z.boolean(),
      reminders: z.boolean(),
      changes: z.boolean(),
      leaders: z.boolean(),
      messages: z.boolean(),
      chat: z.boolean(),
    }),
  }),
  z.strictObject({
    type: z.literal('subscribe'),
    device: z.strictObject({
      endpoint: pushEndpoint,
      keys: z.strictObject({
        auth: z.string().regex(/^[\w-]{22}$/u),
        p256dh: z.string().regex(/^B[\w-]{86}$/u),
      }),
    }),
  }),
  z.strictObject({ type: z.literal('unsubscribe'), endpoint: pushEndpoint.optional() }),
  z.strictObject({
    type: z.enum(['chat', 'broadcast']),
    teamId: z.uuid(),
    nonce: z.uuid(),
    body: text.min(1),
  }),
]) satisfies z.ZodType<CommunicationChange>;
