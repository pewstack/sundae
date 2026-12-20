'use client';

import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@sundae/design-system/components/item';
import { LayoutGridIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { ChurchActions, ChurchApp } from '../../contracts';
import { ChurchAppControls } from './ChurchAppControls';

export const ChurchAppList = (props: {
  churchId: string;
  apps: ChurchApp[];
  setChurchApp?: ChurchActions['setChurchApp'];
}) => {
  const t = useTranslations('Churches');

  return (
    <section>
      <h2 className="text-heading-2 text-heading">{t('apps_heading')}</h2>
      <p className="mt-1 text-body-sm text-subtle-foreground">{t('apps_description')}</p>
      {!props.apps.length && (
        <Empty>
          <LayoutGridIcon aria-hidden="true" />
          <EmptyTitle>{t('no_apps')}</EmptyTitle>
        </Empty>
      )}
      <ItemGroup className="mt-3">
        {props.apps.map((app) => (
          <Item key={app.id}>
            <ItemContent className="basis-52">
              <ItemTitle>{app.name}</ItemTitle>
              <ItemDescription>{app.description}</ItemDescription>
            </ItemContent>
            <ChurchAppControls
              churchId={props.churchId}
              app={app}
              setChurchApp={props.setChurchApp}
            />
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
};
