import gathering from '@sundae/first-light/gathering.svg';
import hillside from '@sundae/first-light/hillside.svg';
import morning from '@sundae/first-light/morning.svg';
import peace from '@sundae/first-light/peace.svg';
import river from '@sundae/first-light/river.svg';
import sending from '@sundae/first-light/sending.svg';
import word from '@sundae/first-light/word.svg';
import type { useTranslations } from 'next-intl';
import { itemFrom } from './Model';
import type { Arrangement, Setlist, Song } from './Model';

type Translate = ReturnType<typeof useTranslations>;
export type LibraryId = 'chapel' | 'personal' | 'choir';

const tracks = [
  ['morning', morning, 'G', 84, 232, 'Maya Ellis', 'opening', 'band'],
  ['river', river, 'D', 96, 188, 'Leo Bennett', 'still', 'acoustic'],
  ['peace', peace, 'A', 72, 254, 'The Willows', 'closing', 'voices'],
  ['gather', gathering, 'F', 110, 211, 'Maya Ellis', 'opening', 'acoustic'],
  ['hills', hillside, 'C', 78, 196, 'June Park', 'still', 'band'],
  ['sending', sending, 'E', 124, 177, 'Leo Bennett', 'closing', 'band'],
  ['word', word, 'B♭', 68, 242, 'The Willows', 'still', 'voices'],
  ['home', river, 'D', 90, 197, 'Noé Martin', 'closing', 'acoustic'],
  ['winter', peace, 'A', 80, 146, 'June Park', 'still', 'voices'],
] as const;

export function blankSong(t: Translate, language: string): Song {
  return {
    id: crypto.randomUUID(),
    title: '',
    art: gathering,
    artist: '',
    writers: '',
    language,
    rights: 'original',
    tags: [],
    collections: [],
    files: [],
    arrangements: [
      {
        id: 'a',
        name: t('acoustic'),
        key: 'G',
        tempo: 84,
        meter: '4/4',
        seconds: 180,
        source: '',
        revisions: [],
      },
    ],
  };
}

function sample(
  track: (typeof tracks)[number],
  options: { t: Translate; locale: string; personal: boolean },
): Song {
  const [id, art, key, tempo, seconds, artist, collection, style] = track;
  const { t, locale, personal } = options;
  const verse = `{start_of_verse: ${t('verse')}}\n${t(`${id}_verse`)}\n{end_of_verse}`;
  const chorus = `{start_of_chorus: ${t('chorus')}}\n${t(`${id}_chorus`)}\n{end_of_chorus}`;
  const second = `{start_of_verse: ${t('verse_two')}}\n${t('morning_second')}\n{end_of_verse}`;
  const source =
    id === 'morning' ? [verse, chorus, second].join('\n\n') : [verse, chorus].join('\n\n');
  const current = { version: 1, date: '2026-11-18', author: artist, key, source };
  const arrangement: Arrangement = {
    id: 'a',
    name: t(style),
    key,
    tempo,
    seconds,
    meter: id === 'peace' ? '6/8' : '4/4',
    source,
    revisions: [current],
  };
  const arrangements = [arrangement];
  if (id === 'morning' || id === 'river') {
    const alternate = source.replace(
      `{start_of_verse: ${t('verse')}}`,
      `{start_of_verse: ${t('verse')}}\n{comment: ${t('intro')}}`,
    );
    arrangements.push({
      ...arrangement,
      id: 'b',
      name: t(style === 'band' ? 'acoustic' : 'band'),
      tempo: tempo - 8,
      seconds: seconds - 22,
      source: alternate,
      revisions: [{ ...current, source: alternate }],
    });
  }
  if (id === 'morning') {
    arrangement.revisions = [
      { ...current, source: `${verse}\n${chorus}` },
      { ...current, version: 2, date: '2026-12-03' },
    ];
    if (personal) {
      arrangement.draft = `${source}\n{comment: ${t('intro')}}`;
    }
  }
  const otherLanguage = locale === 'fr' ? 'en' : 'fr';
  const rights: Song['rights'] = id === 'gather' ? 'licensed' : 'original';
  const song: Song = {
    id,
    title: t(id),
    art,
    artist,
    writers: artist === 'The Willows' ? 'Jo Ray, Noé Martin' : artist,
    aliases: id === 'morning' ? t('morning_alias') : undefined,
    catalog: String(4081 + tracks.indexOf(track)),
    language: id === 'home' ? otherLanguage : locale,
    rights: id === 'word' ? 'unverified' : rights,
    tags: [t(tempo > 80 ? 'bright' : 'calm'), t(style)],
    collections: [t(collection)],
    favorite: id === 'morning' || id === 'peace',
    archived: id === 'winter',
    files:
      id === 'word'
        ? []
        : [{ id: 'demo', name: t('demo'), kind: 'audio', key, arrangementId: 'a' }],
    arrangements,
  };
  if (id === 'morning') {
    song.files.push(
      { id: 'memo', name: t('take'), kind: 'audio', key, private: true },
      {
        id: 'guitar',
        name: `${t('guitar_part')}.pdf`,
        kind: 'pdf',
        key,
        required: true,
        restricted: true,
      },
    );
  }
  return song;
}

export function samples(id: LibraryId, options: { t: Translate; locale: string }) {
  const { t, locale } = options;
  const songs = tracks
    .filter(([name]) => {
      if (id === 'personal') {
        return ['morning', 'home'].includes(name);
      }
      if (id === 'choir') {
        return ['word', 'peace', 'winter'].includes(name);
      }
      return name !== 'word';
    })
    .map((track) => sample(track, { ...options, personal: id === 'personal' }));
  if (id === 'personal') {
    const idea = blankSong(t, locale);
    idea.title = t('untitled');
    idea.files.push({ id: 'memo', name: t('take'), kind: 'audio', private: true });
    songs.push(idea);
  }
  const items = songs
    .filter((song) => !song.archived)
    .flatMap((song) => {
      const [arrangement] = song.arrangements;
      return arrangement?.source ? [itemFrom(song, arrangement)] : [];
    });
  const sets: Setlist[] =
    id === 'chapel'
      ? [
          { id: 'friday', name: t('friday'), items: items.slice(0, 3) },
          { id: 'last', name: t('last_week'), items: items.slice(0, 2).toReversed() },
        ]
      : [{ id, name: t(id === 'personal' ? 'private_set' : 'choir_set'), items }];
  return {
    songs,
    sets,
    recent: songs
      .slice(0, 2)
      .toReversed()
      .map((song) => song.id),
  };
}
