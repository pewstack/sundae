import { describe, expect, it } from 'vitest';
import { ServiceTypeValidation } from './index';

const service = {
  id: 'b6bf1dd0-9952-4338-aea5-33a0a9de9001',
  version: 0,
  name: ' Sunday worship ',
  venue: ' Chapel ',
  timezone: 'Europe/Stockholm',
  time: '10:00',
};

describe('Service type input', () => {
  it('trims names and venues before saving', () => {
    expect(ServiceTypeValidation.parse(service)).toStrictEqual({
      ...service,
      name: 'Sunday worship',
      venue: 'Chapel',
    });
  });

  it.each([
    { name: ' ' },
    { name: 'a'.repeat(101) },
    { name: 'a\0b' },
    { venue: 'a'.repeat(201) },
    { time: '25:00' },
    { time: '10:00:00' },
    { timezone: 'Mars/Base' },
    { version: -1 },
    { churchId: 'other' },
  ])('rejects invalid service type fields %j', (input) => {
    expect(ServiceTypeValidation.safeParse({ ...service, ...input }).success).toBeFalsy();
  });
});
