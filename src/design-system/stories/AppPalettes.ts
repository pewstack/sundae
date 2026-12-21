// Match the installed app definitions without importing app packages into the design system.
export const workspacePalettes = [
  { id: 'organizations', name: 'app_organizations', icon: 'building', accent: 'blue' },
  { id: 'users', name: 'app_users', icon: 'user', accent: 'slate' },
  { id: 'churches', name: 'app_churches', icon: 'church', accent: 'amber' },
  { id: 'counter', name: 'app_counter', icon: 'hash', accent: 'pine' },
  { id: 'songs', name: 'app_songs', icon: 'music', accent: 'rose' },
] as const;
