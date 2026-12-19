export type Attachment = {
  id: string;
  name: string;
  kind: 'pdf' | 'photo' | 'audio' | 'video' | 'link' | 'document';
  key?: string;
  url?: string;
  private?: boolean;
  restricted?: boolean;
  required?: boolean;
  arrangementId?: string;
};

type Revision = {
  version: number;
  author: string;
  date: string;
  source: string;
  key: string;
};

export type Arrangement = {
  id: string;
  name: string;
  key: string;
  tempo: number;
  meter: string;
  seconds: number;
  capo?: number;
  source: string;
  draft?: string;
  draftInfo?: {
    title: string;
    name: string;
    key: string;
    tempo: number;
    meter: string;
    seconds: number;
  };
  deviceCopy?: string;
  revisions: Revision[];
};

export type Song = {
  id: string;
  title: string;
  art: string;
  artist: string;
  writers: string;
  language: string;
  aliases?: string;
  firstLine?: string;
  catalog?: string;
  publisher?: string;
  translator?: string;
  notice?: string;
  url?: string;
  rights: 'original' | 'public' | 'licensed' | 'unverified';
  tags: string[];
  collections: string[];
  favorite?: boolean;
  archived?: boolean;
  submitted?: boolean;
  files: Attachment[];
  arrangements: Arrangement[];
};

export type Part = {
  song: Song;
  arrangement: Arrangement;
  concert: string;
  capo: number;
  cue?: string;
};

export type View = 'both' | 'chords' | 'lyrics';

export const keys = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

const sharps = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const flats = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

function pitch(note: string) {
  const name = note.replace('#', '♯').replace('b', '♭').replace(/m$/u, '');
  return Math.max(sharps.indexOf(name), flats.indexOf(name));
}

function wrap(value: number) {
  return ((value % 12) + 12) % 12;
}

export function shift(key: string, semitones: number) {
  if (pitch(key) === -1) {
    return key;
  }
  return keys[wrap(pitch(key) + semitones)] ?? key;
}

export function transposeChord(chord: string, from: string, to: string) {
  if (from === to || pitch(from) < 0 || pitch(to) < 0) {
    return chord;
  }
  const scale = /[♭b]|^F$/u.test(to) ? flats : sharps;
  return chord.replaceAll(
    /(^|\/)([A-G][#♯b♭]?)/gu,
    (original: string, slash: string, note: string) => {
      if (pitch(note) < 0) {
        return original;
      }
      const index = wrap(pitch(note) + pitch(to) - pitch(from));
      return slash + (to === 'F♯' && index === 5 ? 'E♯' : scale[index]);
    },
  );
}

export function duration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function sectionsOf(source: string) {
  const sections: { name: string; lines: string[] }[] = [];
  let section = { name: '', lines: [] as string[] };
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    const start = line.match(/^\{(?:start_of_|so)(\w+)(?::\s*([^}]*))?\}/u);
    if (start) {
      section = { name: start[2] ?? start[1] ?? '', lines: [] };
      sections.push(section);
    } else if (
      line &&
      (!line.startsWith('{') || /^\{(?:c|comment):/u.test(line)) &&
      !line.startsWith('#')
    ) {
      if (!sections.length) {
        sections.push(section);
      }
      section.lines.push(line);
    }
  }
  const sequence = source.match(/^\{sequence:\s*([^}]+)\}/mu)?.[1]?.split(',');
  const ordered = sequence?.flatMap(
    (name) => sections.find((item) => item.name === name.trim()) ?? [],
  );
  return ordered?.length ? ordered : sections;
}

export function plainLyrics(source: string) {
  return source.replaceAll(/\[[^\]]*\]|\{[^}]*\}/gu, '').trim();
}

export type SetItem = {
  id: string;
  songId: string;
  arrangement: Arrangement;
  concert: string;
  sequence?: string;
  cue?: string;
};

export type Setlist = { id: string; name: string; items: SetItem[] };

export function itemFrom(song: Song, arrangement: Arrangement): SetItem {
  return { id: crypto.randomUUID(), songId: song.id, arrangement, concert: arrangement.key };
}

export type Preferences = {
  view: View;
  size: number;
  spacing: number;
  instrument: string;
  capo: number;
  notes: Record<string, string>;
};

export const defaults: Preferences = {
  view: 'both',
  size: 19,
  spacing: 1.4,
  instrument: 'piano',
  capo: 0,
  notes: {},
};

export function partFor(item: SetItem, song: Song): Part {
  const { arrangement, concert, sequence } = item;
  const source = sequence
    ? `{sequence: ${sequence}}\n${arrangement.source.replace(/^\{sequence:.*\}$/mu, '')}`
    : arrangement.source;
  return { song, arrangement: { ...arrangement, source }, concert, capo: 0, cue: item.cue };
}

export function concerns(part: Part) {
  const { song, arrangement, concert } = part;
  const files = song.files.filter(
    (file) => !file.private && (!file.arrangementId || file.arrangementId === arrangement.id),
  );
  const problems: { label: string; file?: string; key?: string; required?: boolean }[] = [];
  if (!arrangement.source) {
    problems.push({ label: 'missing_chart', required: true });
  }
  if (song.rights === 'unverified') {
    problems.push({ label: 'access', required: true });
  }
  if (!files.some((file) => file.kind === 'audio')) {
    problems.push({ label: 'missing_audio' });
  }
  for (const file of files) {
    if (file.key && file.key !== concert) {
      problems.push({
        label: 'wrong_key',
        file: file.name,
        key: file.key,
        required: file.required,
      });
    }
  }
  return problems;
}
