import { useTranslations } from 'use-intl';
import type { Setlist, Song } from '../Library';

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
    revision: 1,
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
  const entries = music.map((song) => ({ id: song.id, songId: song.id, key: song.key }));
  const sets: Setlist[] = [
    { id: 'friday', title: t('friday'), entries },
    { id: 'last-week', title: t('last_week'), entries: entries.toReversed() },
  ];
  return { songs, sets };
}
