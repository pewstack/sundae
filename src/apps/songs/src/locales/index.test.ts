import { describe, expect, it } from 'vitest';
import { loadMessages } from './index';

describe(loadMessages, () => {
  it.each(['en', 'fr', 'sv', 'ru'])('excludes Storybook examples in %s', async (locale) => {
    const messages = await loadMessages(locale);

    expect(messages).not.toHaveProperty('SongStories');

    for (const key of [
      'morning',
      'river',
      'peace',
      'friday',
      'last_week',
      'prototype',
      'guide_track',
      'audio_file',
      'recording_mismatch',
    ]) {
      expect(messages.Songs).not.toHaveProperty(key);
    }
  });
});
