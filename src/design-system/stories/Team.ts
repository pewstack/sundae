import amelia from '@sundae/first-light/portrait-ab.svg';
import daniel from '@sundae/first-light/portrait-dp.svg';
import lea from '@sundae/first-light/portrait-lm.svg';
import maya from '@sundae/first-light/portrait-mp.svg';
import noah from '@sundae/first-light/portrait-nw.svg';

export const team = [
  { name: 'Amelia Brooks', art: amelia, role: 'leader', status: 'accepted' },
  { name: 'Daniel Park', art: daniel, role: 'guitar', status: 'accepted' },
  { name: 'Léa Martin', art: lea, role: 'keys', status: 'waiting' },
  { name: 'Noah Wilson', art: noah, role: 'speaker', status: 'accepted' },
  { name: 'Maya Patel', art: maya, role: 'reader', status: 'declined' },
] as const;
export const tones = {
  accepted: 'success',
  waiting: 'warning',
  declined: 'destructive',
} as const;
