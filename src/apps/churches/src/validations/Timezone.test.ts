import { describe, expect, it } from 'vitest';
import { defaultChurchTimezone } from './Timezone';

describe(defaultChurchTimezone, () => {
  it('uses the saved organization time zone', () => {
    expect(defaultChurchTimezone('{"timeZone":"America/New_York"}')).toBe('America/New_York');
  });

  it.each([null, 'missing', '{}', '{"timeZone":"Mars/Base"}'])(
    'falls back to UTC for %j',
    (metadata) => {
      expect(defaultChurchTimezone(metadata)).toBe('UTC');
    },
  );
});
