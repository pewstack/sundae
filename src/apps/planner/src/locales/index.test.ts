import { describe, expect, it } from 'vitest';
import { noticeText } from './index';

describe(noticeText, () => {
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
