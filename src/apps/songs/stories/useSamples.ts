import { useTranslations } from 'use-intl';
import type { Collection, Song } from '../src/contracts';

export const tracks = [
  { id: 'morning', key: 'G', tempo: 84, url: new URL('audio/morning.mp3', import.meta.url).href },
  { id: 'river', key: 'D', tempo: 96, url: new URL('audio/river.mp3', import.meta.url).href },
  { id: 'peace', key: 'A', tempo: 72, url: new URL('audio/peace.mp3', import.meta.url).href },
] as const;

export function useSamples() {
  const t = useTranslations('Songs');
  const sample = useTranslations('SongStories');

  const songs: Song[] = tracks.map(({ id, key, tempo }) => ({
    id,
    key,
    tempo,
    songId: id,
    revisionId: id,
    version: 1,
    revision: 1,
    publishedAt: '2026-03-20T12:00:00Z',
    publishedBy: sample(`${id}.writer`),
    artist: '',
    credits: '',
    source: '',
    language: '',
    meter: '4/4',
    archived: false,
    title: sample(`${id}.title`),
    writer: sample(`${id}.writer`),
    arrangement: t('acoustic'),
    chart: [
      `# ${t('verse')}`,
      sample(`${id}.verse`),
      `# ${t('chorus')}`,
      sample(`${id}.chorus`),
      `# ${t('bridge')}`,
      sample(`${id}.bridge`),
      `# ${t('final_chorus')}`,
      sample(`${id}.chorus`),
    ].join('\n'),
  }));
  const entries = tracks.map((song) => ({ id: song.id, revisionId: song.id, key: song.key }));
  const collections: Collection[] = [
    {
      id: 'friday',
      version: 1,
      title: sample('friday'),
      isPublic: true,
      isOwner: true,
      canClaim: false,
      entries,
    },
    {
      id: 'last-week',
      version: 1,
      isPublic: true,
      isOwner: false,
      canClaim: true,
      title: sample('last_week'),
      entries: entries.toReversed().map((entry) => ({ ...entry, id: `past-${entry.id}` })),
    },
  ];
  return { songs, collections };
}
