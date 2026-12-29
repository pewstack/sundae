/**
 * Turns a display name into a URL-safe slug: lowercase letters, numbers and hyphens.
 * @param value - Name to derive the slug from.
 * @returns The slug, or "organization" when the name has no sluggable characters.
 */
export const slugify = (value: string) => {
  const slug = value
    .normalize('NFKD')
    .replaceAll(/[\u0300-\u036F]/gu, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, '-')
    .replaceAll(/^-|-$/gu, '');
  return slug || 'organization';
};
