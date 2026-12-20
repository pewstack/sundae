export { AppIcon } from '@sundae/design-system/components/app-icon';

const accents = new Map([
  ['blue', 'var(--color-app-organization)'],
  ['amber', 'var(--color-app-churches)'],
  ['slate', 'var(--color-slate)'],
  ['rose', 'var(--color-app-songs)'],
  ['green', 'var(--color-app-services)'],
  ['orange', 'var(--color-app-people)'],
  ['violet', 'var(--color-app-checkins)'],
]);

export function appColor(accent?: string) {
  return accents.get(accent ?? '') ?? 'var(--color-brand-pine)';
}
