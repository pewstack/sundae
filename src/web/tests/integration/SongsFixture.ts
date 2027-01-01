import { readdir, readFile } from 'node:fs/promises';

export async function initializeSongs(execute: (sql: string) => Promise<unknown>) {
  const folder = new URL('../../../../migrations/', import.meta.url);
  const contents = await readdir(folder);
  const files = contents.filter((file) => file.endsWith('.sql')).toSorted();
  const sources = await Promise.all(
    files.map(async (file) => await readFile(new URL(file, folder), 'utf-8')),
  );
  await execute(sources.join('\n'));
  await execute(`
    INSERT INTO "user" (id, name, email) VALUES
      ('editor', 'Sam', 'sam@example.com'), ('reader', 'Jo', 'jo@example.com'),
      ('musician', 'Alex', 'alex@example.com');
    INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
    INSERT INTO organization_member (id, organization_id, user_id, role) VALUES
      ('one', 'org', 'editor', 'owner'), ('two', 'org', 'reader', 'member'),
      ('three', 'org', 'musician', 'member');
    INSERT INTO church (id, name, slug, organization_id) VALUES
      ('north', 'North', 'north', 'org'), ('south', 'South', 'south', 'org');
    INSERT INTO church_member (id, church_id, user_id, role) VALUES
      ('north-reader', 'north', 'reader', 'member'),
      ('north-musician', 'north', 'musician', 'editor'),
      ('south-musician', 'south', 'musician', 'admin');
    INSERT INTO church_role (id, church_id, name, permission) VALUES
      ('north-member', 'north', 'member', '{"songs.library":["read"],"songs.collections":["read"]}'),
      ('north-editor', 'north', 'editor', '{"songs.library":["read"],"songs.collections":["read","write"]}');
    INSERT INTO church_app (id, church_id, app_id, enabled) VALUES
      ('songs-north', 'north', 'songs', true), ('songs-south', 'south', 'songs', true);
  `);
}
