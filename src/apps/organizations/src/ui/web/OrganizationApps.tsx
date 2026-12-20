'use client';

import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import { SettingsPage, SettingsHeading } from '@sundae/design-system/components/settings-page';
import { Status } from '@sundae/design-system/components/status';
import { useAppNavigation } from '@sundae/libs/navigation';
import { LayoutGridIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';

export function OrganizationApps(props: {
  church?: { name: string; canManage: boolean };
  setup: { hasOrganization: boolean; path: string };
  apps: {
    id: string;
    name: string;
    description: string;
    color: string;
    icon: React.ReactNode;
    controls?: React.ReactNode;
  }[];
}) {
  const t = useTranslations('Organization');
  const { Link } = useAppNavigation();
  return (
    <SettingsPage>
      <SettingsHeading title={t('apps')} />
      <div>
        <p className="mb-4 text-subtle-foreground">
          {props.church
            ? t.rich(props.church.canManage ? 'apps_description' : 'apps_read_only', {
                name: props.church.name,
                church: (name) => <strong className="text-foreground">{name}</strong>,
              })
            : t.rich(
                props.setup.hasOrganization ? 'apps_choose_church' : 'apps_choose_organization',
                {
                  link: (label) => (
                    <Link className="inline-link" href={props.setup.path}>
                      {label}
                    </Link>
                  ),
                },
              )}
        </p>
        {!props.apps.length && (
          <Empty>
            <LayoutGridIcon aria-hidden="true" />
            <EmptyTitle>{t('no_apps')}</EmptyTitle>
          </Empty>
        )}
        <ul className="divide-y divide-border">
          {props.apps.map((app) => (
            <li key={app.id} className="flex items-start gap-3 py-4">
              <span
                className="size-10 shrink-0 rounded-lg p-2"
                style={{
                  color: app.color,
                  backgroundColor: 'color-mix(in srgb, currentColor 12%, transparent)',
                }}
              >
                {app.icon}
              </span>
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-52">
                  <span className="text-label">{app.name}</span>
                  <p className="text-caption text-subtle-foreground">{app.description}</p>
                </div>
                {app.controls ?? <Status variant="success">{t('available')}</Status>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SettingsPage>
  );
}
