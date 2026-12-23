export type SampleAccount = { id: string; name: string; email: string };

/** Password every sample account signs in with. Documented in the local setup guide. */
export const sampleAccountPassword = 'sundae-sample';

/**
 * The two sample accounts seeded for local development, testing and demo
 * deployments: an editor and a read-only member. Shared between the seeder,
 * which needs no app dependencies beyond the database, and the sign-in
 * screen, which shows these in demo mode and must stay free of server-only
 * imports to reach the browser bundle.
 */
export const sampleAccounts = {
  editor: { id: 'seed-user-editor', name: 'Sam Rivera', email: 'editor@sundae.sample' },
  reader: { id: 'seed-user-reader', name: 'Jo Lindqvist', email: 'reader@sundae.sample' },
} satisfies Record<'editor' | 'reader', SampleAccount>;
