import { describe, expect, it } from 'vitest';
import { mediaLimit } from '../contracts/Media';
import { mediaFormat, mediaUpload } from './Media';

describe('Media uploads', () => {
  it('accepts a Unicode filename at the upload limit', () => {
    expect(
      mediaUpload.safeParse({ filename: 'Sång 1.mp3', size: mediaLimit }).success,
    ).toBeTruthy();
  });

  it.each([
    '../track.wav',
    'slides.pptx\r\n',
    '.env',
    'one\\two',
    'sheet\0.pdf',
    'song\u202Etxt.exe',
  ])('rejects unsafe filenames such as %s', (filename) => {
    expect(mediaUpload.safeParse({ filename, size: 1 }).success).toBeFalsy();
  });

  it.each([0, -1, 0.5, mediaLimit + 1])('rejects an invalid byte count of %i', (size) => {
    expect(mediaUpload.safeParse({ filename: 'test.pdf', size }).success).toBeFalsy();
  });
});

describe(mediaFormat, () => {
  it.each(['page.html', 'image.svg', 'theme.js', 'script.exe', 'README'])('refuses %s', (name) => {
    expect(mediaFormat(name)).toBeFalsy();
  });

  it.each(['.pptx', '.key', '.pro', '.docx', '.xlsx', '.zip'])(
    'forces download for production files with extension %s',
    (ext) => {
      expect(mediaFormat(`guide${ext}`)?.contentType).toBe('application/octet-stream');
    },
  );

  it.each([
    ['slides.PDF', '%PDF-1.6', 'application/pdf'],
    ['video.mp4', '0000ftypisom', 'video/mp4'],
    ['track.m4a', '0000ftypM4A', 'audio/mp4'],
    ['picture.webp', 'RIFF0000WEBP', 'image/webp'],
    ['track.wav', 'RIFF0000WAVE', 'audio/wav'],
  ])('requires matching header bytes for inline %s', (name, header, mime) => {
    const format = mediaFormat(name);

    expect(format?.contentType).toBe(mime);
    expect(format?.matches(header)).toBeTruthy();
    expect(format?.matches('<html>')).toBeFalsy();
  });
});
