import { describe, expect, it } from 'vitest';
import { noticeText } from './index';

describe(noticeText, () => {
  it('includes revised duties and venue in the email and keeps them off the lock screen', async () => {
    const notice = await noticeText({
      locale: 'en',
      link: 'https://example.org/north/planner/my-schedule',
      entry: {
        kind: 'rescheduled',
        id: 'notice',
        createdAt: '',
        venue: 'Chapel',
        duties: [
          {
            id: 'call',
            kind: 'rehearsal',
            start: '2031-02-26 · 21:30 America/New_York',
            minutes: 45,
          },
        ],
      },
    });

    expect(notice.text).toContain('Chapel');
    expect(notice.text).toContain('Rehearsal · 2031-02-26 · 21:30 America/New_York · 45 min');
    expect(notice.title).not.toMatch(/Chapel|21:30|Rehearsal/u);
  });

  it.each([
    ['en', 'Volunteer request'],
    ['fr', 'Demande de participation'],
    ['ru', 'Приглашение к служению'],
    ['sv', 'Förfrågan om tjänstgöring'],
  ] as const)('renders %s with all dates and a private lock screen', async (locale, subject) => {
    const link = 'https://example.org/north/planner/my-schedule';
    const entry = {
      kind: 'request' as const,
      id: 'request',
      createdAt: '',
      name: 'Max',
      body: 'Bring headphones',
      dates: ['2099-03-01', '2099-03-08'],
    };
    const notice = await noticeText({ entry, locale, link });

    expect(notice.subject).toBe(subject);
    expect(notice.text).toContain(entry.dates.join(', '));
    expect(notice.text).toContain(link);
    expect(notice.title).not.toContain(entry.name);
    expect(notice.title).not.toContain(entry.body);
  });
});
