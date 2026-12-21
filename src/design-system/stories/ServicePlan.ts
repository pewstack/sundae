import gathering from '@sundae/first-light/gathering.svg';
import sending from '@sundae/first-light/sending.svg';
import word from '@sundae/first-light/word.svg';

export const songs = [
  { title: 'morning', key: 'G' },
  { title: 'river', key: 'D' },
  { title: 'peace', key: 'C' },
] as const;

export const plan = [
  {
    title: 'gathering',
    art: gathering,
    start: '10:00',
    duration: 15,
    items: [
      { time: '10:00', label: 'welcome', minutes: 3 },
      { time: '10:03', song: 0, minutes: 5 },
      { time: '10:08', song: 1, minutes: 4 },
      { time: '10:12', label: 'prayer', minutes: 3 },
    ],
  },
  {
    title: 'word',
    art: word,
    start: '10:15',
    duration: 30,
    items: [
      { time: '10:15', label: 'reading', minutes: 4 },
      { time: '10:19', label: 'message', minutes: 21 },
      { time: '10:40', label: 'response_prayer', minutes: 5 },
    ],
  },
  {
    title: 'sending',
    art: sending,
    start: '10:45',
    duration: 15,
    items: [
      { time: '10:45', label: 'news', minutes: 3 },
      { time: '10:48', song: 2, minutes: 5 },
      { time: '10:53', label: 'blessing', minutes: 3 },
      { time: '10:56', label: 'postlude', minutes: 4 },
    ],
  },
] as const;
