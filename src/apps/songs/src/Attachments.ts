import type { Key } from './Chart';
import type { SongAttachment } from './contracts';
import { maxAttachmentBytes } from './Limits';

export function referenceUrl(input: string) {
  const value = input.trim();
  if (
    !/^https:\/\/[^/\\]/iu.test(value) ||
    /[\s\\\p{Cc}]/u.test(value) ||
    !value.isWellFormed() ||
    value.length > 2048
  ) {
    return null;
  }
  const url = URL.parse(value);
  return url && !url.username && !url.password && url.href.length <= 2048 ? url.href : null;
}

export function matchingAttachments(attachments: SongAttachment[], key: Key) {
  const matching: SongAttachment[] = [];
  const other: SongAttachment[] = [];
  for (const item of attachments) {
    if (item.key === null || item.key === key) {
      matching.push(item);
    } else {
      other.push(item);
    }
  }
  return { matching, other };
}

const formats = [
  { extension: 'pdf', contentType: 'application/pdf', kind: 'pdf' },
  { extension: 'mp3', contentType: 'audio/mpeg', kind: 'audio' },
  { extension: 'wav', contentType: 'audio/wav', kind: 'audio' },
  { extension: 'm4a', contentType: 'audio/mp4', kind: 'audio' },
] as const;

export const attachmentAccept = formats.map((format) => `.${format.extension}`).join(',');

export function attachmentFormat(file: Pick<File, 'type' | 'name' | 'size'>) {
  if (file.size < 1 || file.size > maxAttachmentBytes) {
    return null;
  }
  const type = file.type.replace('audio/x-wav', 'audio/wav').replace('audio/x-m4a', 'audio/mp4');
  return formats.find(
    (format) =>
      file.name.toLowerCase().endsWith(`.${format.extension}`) &&
      (!type || type === format.contentType),
  );
}

function signature(bytes: Uint8Array, offset: number, tag: string) {
  return new TextDecoder().decode(bytes.subarray(offset, offset + tag.length)) === tag;
}

// ID3 tags can contain arbitrary artwork. Look for an MPEG layer III frame past the tag.
function mp3Frame(bytes: Uint8Array) {
  let offset = 0;
  if (signature(bytes, 0, 'ID3')) {
    if (bytes.length < 10 || bytes.subarray(6, 10).some((part) => part > 127)) {
      return false;
    }
    offset = 10 + bytes.subarray(6, 10).reduce((size, part) => size * 128 + part, 0);
  }
  const first = bytes[offset];
  const second = bytes[offset + 1] ?? 0;
  const third = bytes[offset + 2] ?? 0;
  /* oxlint-disable no-bitwise -- MPEG frame header fields share a byte. */
  return (
    first === 255 &&
    (second & 0xe6) === 0xe2 &&
    (second & 0x18) !== 8 &&
    (third & 0xf0) !== 0xf0 &&
    (third & 0x0c) !== 0x0c &&
    bytes.length > offset + 24
  );
  /* oxlint-enable no-bitwise */
}

// WAV chunks may include metadata before the format and one padding byte after odd sizes.
function wavRecording(bytes: Uint8Array) {
  if (!signature(bytes, 0, 'RIFF') || !signature(bytes, 8, 'WAVE')) {
    return false;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = view.getUint32(4, true) + 8;
  if (end > bytes.length) {
    return false;
  }
  let hasFormat = false;
  let offset = 12;
  while (offset + 8 <= end) {
    const size = view.getUint32(offset + 4, true);
    if (offset + 8 + size > end) {
      return false;
    }
    if (signature(bytes, offset, 'fmt ')) {
      hasFormat = size >= 16;
    } else if (signature(bytes, offset, 'data')) {
      return hasFormat && size > 0;
    }
    offset += 8 + size + (size % 2);
  }
  return false;
}

// Confirm the container signature independently of the browser's file name and MIME type.
export function matchesFileContent(bytes: Uint8Array, extension: string) {
  switch (extension) {
    case 'pdf': {
      return (
        signature(bytes, 0, '%PDF-') &&
        new TextDecoder().decode(bytes.slice(-1024)).trimEnd().endsWith('%%EOF')
      );
    }
    case 'mp3': {
      return mp3Frame(bytes);
    }
    case 'wav': {
      return wavRecording(bytes);
    }
    case 'm4a': {
      return bytes.length > 32 && signature(bytes, 4, 'ftypM4A ');
    }
    default: {
      return false;
    }
  }
}
