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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import preview from '@sundae/storybook/preview';
import { CalendarIcon, ClockIcon, MapPinIcon, MonitorPlayIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { SelectionControls, ServiceForm } from './Controls';
import { storyMessages } from './messages';
import { OrderOfService, ServingTeam, SongList } from './Patterns';
import { SongPlayer, StageChart } from './Stage';

const meta = preview.meta({
  title: 'Templates/Service planner',
  tags: ['fictional'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Start with the title, publication state and venue. The service order and serving team share a row from 640px. Use the full width for the player and song list. Open French on Stage in the canvas to review the pinned mobile layout.`,
      },
    },
  },
});

function PlannerHeader() {
  const t = useTranslations('Stories');
  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-display-lg wrap-anywhere">{t('service')}</h1>
        <Badge variant="published">{t('published')}</Badge>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-label text-subtle-foreground">
        <span className="inline-flex items-center gap-2">
          <CalendarIcon className="size-4 text-primary" aria-hidden="true" />
          <time dateTime="2026-12-20">{t('date_label')}</time>
        </span>
        <span className="inline-flex items-center gap-2" data-numeric>
          <ClockIcon className="size-4 text-primary" aria-hidden="true" />
          {t('service_time')}
        </span>
        <span className="inline-flex items-center gap-2">
          <MapPinIcon className="size-4 text-primary" aria-hidden="true" />
          {t('hall')}
        </span>
      </div>
    </header>
  );
}

function PlannerSettings() {
  return (
    <div className="grid gap-10 sm:grid-cols-2 sm:gap-16">
      <ServiceForm />
      <SelectionControls />
    </div>
  );
}

function ServicePlanner() {
  const [index, setIndex] = useState(0);
  const t = useTranslations('Stories');
  return (
    <div className="grid gap-6">
      <PlannerHeader />
      <Tabs defaultValue="overview">
        <TabsList aria-label={t('service')}>
          <TabsTrigger value="overview">{t('overview')}</TabsTrigger>
          <TabsTrigger value="songs">{t('songs')}</TabsTrigger>
          <TabsTrigger value="settings">{t('settings')}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <div className="grid gap-9 sm:grid-cols-2 sm:gap-[clamp(32px,5vw,68px)]">
            <OrderOfService />
            <ServingTeam />
          </div>
        </TabsContent>
        <TabsContent value="songs">
          <SongList />
        </TabsContent>
        <TabsContent value="settings">
          <PlannerSettings />
        </TabsContent>
      </Tabs>
      <SongPlayer index={index} onChange={setIndex}>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="stage" className="max-sm:size-11 max-sm:p-0" aria-label={t('stage')}>
              <MonitorPlayIcon aria-hidden="true" />
              <span className="max-sm:hidden">{t('stage')}</span>
            </Button>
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
              <StageChart index={index} onChange={setIndex} />
            </DialogContent>
          </Surface>
        </Dialog>
      </SongPlayer>
    </div>
  );
}

export const Overview = meta.story({
  render: ServicePlanner,
  tags: ['visual'],
});

export const Settings = meta.story({ render: PlannerSettings });

export const ChangingSongs = meta.story({
  render: ServicePlanner,
  parameters: {
    docs: {
      description: {
        story:
          'Open Stage mode and move to the next song. When you exit, the player should keep the selected song and return focus to Stage mode.',
      },
    },
  },
  async play({ canvas, canvasElement, globals, userEvent }) {
    const labels = storyMessages(globals.locale).Stories;
    const trigger = canvas.getByRole('button', { name: labels.stage });
    await userEvent.click(trigger);
    const page = within(canvasElement.ownerDocument.body);
    const dialog = await page.findByRole('dialog', { name: labels.stage });
    await expect(dialog).toHaveStyle({ colorScheme: 'dark' });
    await userEvent.click(within(dialog).getByRole('button', { name: labels.next_song }));
    await expect(within(dialog).getByText(labels.river)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(trigger).toHaveFocus();
    });
    await expect(canvas.getByRole('status')).toHaveTextContent(labels.river);
  },
});

export const FrenchOnStage = meta.story({
  tags: ['visual'],
  render: ServicePlanner,
  globals: { locale: 'fr', theme: 'stage', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages('fr').Stories;
    await userEvent.click(canvas.getByRole('tab', { name: labels.songs }));
    const table = canvas.getByRole('table', { name: labels.songs });
    await expect(table).toHaveStyle({ colorScheme: 'dark' });
    await userEvent.click(canvas.getByRole('tab', { name: labels.overview }));
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});
