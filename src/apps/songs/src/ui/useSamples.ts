import { useTranslations } from 'use-intl';
import type { Collection, Song } from '../contracts';

export function useSamples() {
  const t = useTranslations('Songs');
  const music = [
    { id: 'morning', key: 'G', tempo: 84 },
    { id: 'river', key: 'D', tempo: 96 },
    { id: 'peace', key: 'A', tempo: 72 },
  ] as const;

  const songs: Song[] = music.map(({ id, key, tempo }) => ({
    id,
    key,
    tempo,
    songId: id,
    revisionId: id,
    version: 1,
    revision: 1,
    publishedAt: '2026-03-20T12:00:00Z',
    publishedBy: t(`${id}.writer`),
    artist: '',
    credits: '',
    source: '',
    language: '',
    meter: '4/4',
    archived: false,
    title: t(`${id}.title`),
    writer: t(`${id}.writer`),
    arrangement: t('acoustic'),
    chart: [
      `# ${t('verse')}`,
      t(`${id}.verse`),
      `# ${t('chorus')}`,
      t(`${id}.chorus`),
      `# ${t('bridge')}`,
      t(`${id}.bridge`),
      `# ${t('final_chorus')}`,
      t(`${id}.chorus`),
    ].join('\n'),
  }));
  const entries = music.map((song) => ({ id: song.id, revisionId: song.id, key: song.key }));
  const collections: Collection[] = [
    { id: 'friday', version: 1, title: t('friday'), isPublic: true, isOwner: true, entries },
    {
      id: 'last-week',
      version: 1,
      isPublic: true,
      isOwner: false,
      title: t('last_week'),
      entries: entries.toReversed().map((entry) => ({ ...entry, id: `past-${entry.id}` })),
    },
  ];
  return { songs, collections };
}
