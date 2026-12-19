import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Surface } from '@sundae/design-system/components/surface';
import {
  WorkspaceColumns,
  WorkspaceContent,
  WorkspacePageHeader,
} from '@sundae/design-system/components/workspace';
import { CalendarDaysIcon, ClockIcon, MapPinIcon, MonitorPlayIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { SelectionControls, ServiceForm } from './Controls';
import { Directory } from './Directory';
import { OrderOfService, ServingTeam, SongList, team } from './Patterns';
import type { PlannerPage } from './PlannerShell';
import { PlannerShell } from './PlannerShell';
import type { PlayerProps } from './Stage';
import { SongPlayer, StageChart } from './Stage';

function StageLauncher(props: PlayerProps & { compact?: boolean }) {
  const t = useTranslations('Stories');
  return (
    <Dialog>
      <DialogTrigger asChild>
        {props.compact ? (
          <Button
            size="icon"
            className="ms-2 rounded-full 2xl:size-10.5"
            aria-label={t('stage_player')}
          >
            <MonitorPlayIcon aria-hidden="true" className="size-5" />
          </Button>
        ) : (
          <Button
            variant="stage"
            className="max-sm:size-11 max-sm:p-0 2xl:min-h-11 2xl:px-4.5 2xl:text-[1.125rem]"
            aria-label={t('stage')}
          >
            <MonitorPlayIcon aria-hidden="true" className="size-[1.05em]" />
            <span className="max-sm:hidden">{t('stage')}</span>
          </Button>
        )}
      </DialogTrigger>
      <Surface data-theme="stage" className="contents">
        <DialogContent aria-describedby={undefined} className="bg-background sm:max-w-3xl">
          <div className="flex items-center justify-between">
            <DialogTitle>{t('stage')}</DialogTitle>
            <DialogClose asChild>
              <Button size="icon" variant="ghost" aria-label={t('close')}>
                <XIcon aria-hidden="true" />
              </Button>
            </DialogClose>
          </div>
          <StageChart index={props.index} onChange={props.onChange} />
        </DialogContent>
      </Surface>
    </Dialog>
  );
}

function PlannerHeader(props: PlayerProps & { service: 'service' | 'christmas' }) {
  const t = useTranslations('Stories');
  const christmas = props.service === 'christmas';
  return (
    <WorkspacePageHeader>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 @4xl:flex-none">
        <h1 className="text-heading-1 wrap-anywhere">{t(props.service)}</h1>
        <Badge variant="published" className="px-2.5 leading-tight font-semibold">
          {t('published')}
        </Badge>
      </div>
      <div className="order-last flex w-full flex-wrap gap-x-5 gap-y-1 text-body-sm text-subtle-foreground 2xl:gap-x-6 @4xl:order-none @4xl:w-auto @4xl:border-s @4xl:border-border @4xl:ps-5 @6xl:ps-6 [&_svg]:size-[1em] [&_svg]:text-primary">
        <span className="inline-flex items-center gap-2">
          <CalendarDaysIcon aria-hidden="true" />
          <time dateTime={christmas ? '2026-12-24' : '2026-12-20'}>
            {t(christmas ? 'christmas_date' : 'date_label')}
          </time>
        </span>
        <span className="inline-flex items-center gap-2" data-numeric>
          <ClockIcon aria-hidden="true" />
          {t('service_time')}
        </span>
        <span className="inline-flex items-center gap-2">
          <MapPinIcon aria-hidden="true" />
          {t('hall')}
        </span>
      </div>
      <div className="ms-auto print:hidden">
        <StageLauncher index={props.index} onChange={props.onChange} />
      </div>
    </WorkspacePageHeader>
  );
}

export function PlannerSettings() {
  return (
    <div className="grid gap-10 sm:grid-cols-2 sm:gap-16">
      <ServiceForm />
      <SelectionControls />
    </div>
  );
}

function WorkspacePage(props: {
  page: Exclude<PlannerPage, 'service' | 'christmas'>;
  onNavigate: (page: PlannerPage) => void;
}) {
  const t = useTranslations('Stories');
  const [leader] = team;
  return (
    <>
      <WorkspacePageHeader>
        <h1 className="text-heading-1">{t(props.page)}</h1>
      </WorkspacePageHeader>
      <div className="grid gap-4 py-5">
        {props.page === 'settings' && <PlannerSettings />}
        {props.page === 'app_songs' && <SongList />}
        {props.page === 'people' && <Directory />}
        {props.page === 'worship_team' && <ServingTeam />}
        {props.page === 'teams' && (
          <Button
            variant="outline"
            className="justify-start"
            onClick={() => {
              props.onNavigate('worship_team');
            }}
          >
            {t('worship_team')}
          </Button>
        )}
        {props.page === 'locations' &&
          [t('hall'), t('chapel')].map((venue) => (
            <div key={venue} className="flex items-center gap-2">
              <MapPinIcon aria-hidden="true" className="size-4" />
              {venue}
            </div>
          ))}
        {props.page === 'templates' && <OrderOfService />}
        {props.page === 'schedule' && (
          <p>
            {leader.name} · {t(leader.role)}
          </p>
        )}
        {(props.page === 'schedule' || props.page === 'service_plans') && (
          <>
            <Button
              className="justify-start"
              variant="outline"
              onClick={() => {
                props.onNavigate('service');
              }}
            >
              {t('service')} · {t('date_label')}
            </Button>
            <Button
              className="justify-start"
              variant="outline"
              onClick={() => {
                props.onNavigate('christmas');
              }}
            >
              {t('christmas')} · {t('christmas_date')}
            </Button>
          </>
        )}
      </div>
    </>
  );
}

export function ServicePlanner() {
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState<PlannerPage>('service');
  const player = { index, onChange: setIndex };
  const service = page === 'service' || page === 'christmas';
  return (
    <PlannerShell
      page={page}
      onNavigate={setPage}
      footer={
        (service || page === 'app_songs') && (
          <SongPlayer {...player}>
            <StageLauncher {...player} compact />
          </SongPlayer>
        )
      }
    >
      <WorkspaceContent key={page}>
        {service ? (
          <>
            <PlannerHeader service={page} {...player} />
            <WorkspaceColumns>
              <OrderOfService currentSong={index} onSelectSong={setIndex} />
              <ServingTeam />
            </WorkspaceColumns>
          </>
        ) : (
          <WorkspacePage page={page} onNavigate={setPage} />
        )}
      </WorkspaceContent>
    </PlannerShell>
  );
}
