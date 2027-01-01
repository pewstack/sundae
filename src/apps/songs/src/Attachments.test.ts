import { describe, expect, it } from 'vitest';
import {
  attachmentFormat,
  matchingAttachments,
  matchesFileContent,
  referenceUrl,
} from './Attachments';
import type { SongAttachment } from './contracts';
import { maxAttachmentBytes } from './Limits';
import { attachmentChangeSchema } from './validations';

const reference = {
  type: 'link',
  name: ' Choir rehearsal ',
  key: '',
  revisionId: crypto.randomUUID(),
  url: 'https://example.org/song?a=1#ending',
};

describe(referenceUrl, () => {
  it('keeps HTTPS paths, queries and fragments', () => {
    expect(referenceUrl(`  ${reference.url}  `)).toBe(reference.url);
  });

  it.each([
    '/relative',
    '//example.org/song',
    'http://example.org',
    // oxlint-disable-next-line no-script-url -- Test the rejected scheme.
    'javascript:alert(1)',
    'data:text/html,hi',
    'https://user:pass@example.org',
    'https://example.org\\@other.org',
    'https://bad host',
    'https:///missing-host',
    'https://exa\nmple.org',
    `https://example.org/${'x'.repeat(2048)}`,
  ])('rejects unsafe or invalid reference %s', (url) => {
    expect(referenceUrl(url)).toBeNull();
    expect(attachmentChangeSchema.safeParse({ ...reference, url }).success).toBeFalsy();
  });
});

describe('Attachment changes', () => {
  it('requires a display name, valid key and revision without a client-supplied object key', () => {
    expect(attachmentChangeSchema.parse(reference)).toMatchObject({ name: 'Choir rehearsal' });

    for (const fields of [
      { name: '   ' },
      { name: 'Intro\nEnding' },
      { revisionId: 'stale' },
      { key: 'H' },
      { objectKey: 'org/another/church/north/song-file/a.mp3' },
    ]) {
      expect(attachmentChangeSchema.safeParse({ ...reference, ...fields }).success).toBeFalsy();
    }
  });
});

describe(attachmentFormat, () => {
  const part = { name: 'Part.PDF', type: 'application/pdf', size: maxAttachmentBytes };

  it('accepts a supported file at the size limit and rejects an empty or oversized one', () => {
    expect(attachmentFormat(part)?.kind).toBe('pdf');
    expect(attachmentFormat({ ...part, size: 0 })).toBeFalsy();
    expect(attachmentFormat({ ...part, size: part.size + 1 })).toBeFalsy();
  });

  it('rejects unsupported extensions and conflicting MIME types', () => {
    expect(attachmentFormat({ ...part, name: 'part.pdf.html' })).toBeFalsy();
    expect(attachmentFormat({ ...part, type: 'audio/mpeg' })).toBeFalsy();
    expect(attachmentFormat({ ...part, type: 'text/html' })).toBeFalsy();
  });
});

const encode = (value: string) => new TextEncoder().encode(value);

describe(matchesFileContent, () => {
  it('requires both the document header and end marker for PDF files', () => {
    expect(matchesFileContent(encode('%PDF-1.6\n%%EOF\n'), 'pdf')).toBeTruthy();
    expect(matchesFileContent(encode('%PDF-1.6\n'), 'pdf')).toBeFalsy();
    expect(matchesFileContent(encode('<html>%%EOF'), 'pdf')).toBeFalsy();
  });

  it('distinguishes an MP3 frame from a tag alone and other audio containers', () => {
    const bytes = new Uint8Array(64);
    bytes.set(encode('ID3'));

    expect(matchesFileContent(bytes, 'mp3')).toBeFalsy();

    bytes.set([255, 251, 144, 0], 10);

    expect(matchesFileContent(bytes, 'mp3')).toBeTruthy();
    expect(matchesFileContent(bytes, 'wav')).toBeFalsy();
    expect(matchesFileContent(bytes, 'm4a')).toBeFalsy();
  });

  it('recognizes the M4A signature', () => {
    const bytes = new Uint8Array(64);
    bytes.set(encode('ftypM4A '), 4);

    expect(matchesFileContent(bytes, 'm4a')).toBeTruthy();
  });

  it('accepts WAV recordings with a padded metadata chunk before the format', () => {
    const bytes = new Uint8Array(58);
    const view = new DataView(bytes.buffer);
    bytes.set(encode('RIFF'));
    view.setUint32(4, bytes.length - 8, true);
    bytes.set(encode('WAVEJUNK'), 8);
    view.setUint32(16, 1, true);
    bytes.set(encode('fmt '), 22);
    view.setUint32(26, 16, true);
    bytes.set(encode('data'), 46);
    view.setUint32(50, 4, true);

    expect(matchesFileContent(bytes, 'wav')).toBeTruthy();
    expect(matchesFileContent(bytes.subarray(0, 57), 'wav')).toBeFalsy();

    view.setUint32(16, 1000, true);

    expect(matchesFileContent(bytes, 'wav')).toBeFalsy();
  });
});

describe(matchingAttachments, () => {
  it('separates other keys while keeping material for every key with each appearance', () => {
    const guide: SongAttachment = {
      id: crypto.randomUUID(),
      revisionId: reference.revisionId,
      key: 'D',
      name: 'Guide',
      source: { kind: 'link', url: reference.url },
    };
    const lyrics = { ...guide, key: null, name: 'Lyrics' };
    const items = [guide, lyrics];

    expect(matchingAttachments(items, 'D')).toStrictEqual({ matching: items, other: [] });
    expect(matchingAttachments(items, 'A')).toStrictEqual({ matching: [lyrics], other: [guide] });
  });
});
