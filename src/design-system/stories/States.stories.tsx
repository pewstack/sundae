import { Button } from '@sundae/design-system/components/button';
import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import { Skeleton } from '@sundae/design-system/components/skeleton';
import { Spinner } from '@sundae/design-system/components/spinner';
import {
  Toast,
  ToastClose,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@sundae/design-system/components/toast';
import preview from '@sundae/storybook/preview';
import { MusicIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { usage } from './usage';

function Notification() {
  const t = useTranslations('Stories');
  const [open, setOpen] = useState(false);

  return (
    <ToastProvider label={t('notification')}>
      <Button
        className="self-start"
        variant="outline"
        disabled={open}
        onClick={() => {
          setOpen(true);
        }}
      >
        {t('show_toast')}
      </Button>
      <Toast open={open} onOpenChange={setOpen}>
        <ToastTitle>{t('saved')}</ToastTitle>
        <ToastClose asChild>
          <Button size="icon" variant="ghost" aria-label={t('close')}>
            <XIcon aria-hidden="true" />
          </Button>
        </ToastClose>
      </Toast>
      <ToastViewport label={t('notifications', { hotkey: '{hotkey}' })} />
    </ToastProvider>
  );
}

function Loading() {
  const t = useTranslations('Stories');
  return (
    <div className="grid max-w-md gap-3">
      <output className="flex items-center gap-2 text-label">
        <Spinner />
        {t('loading')}
      </output>
      <div className="flex items-center gap-3">
        <Skeleton className="size-7 rounded-full" />
        <div className="grid flex-1 gap-1">
          <Skeleton className="w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
    </div>
  );
}

function NoSongs() {
  const t = useTranslations('Stories');
  return (
    <Empty>
      <MusicIcon aria-hidden="true" />
      <EmptyTitle>{t('no_songs')}</EmptyTitle>
      {t('empty_hint')}
    </Empty>
  );
}

const meta = preview.meta({
  title: 'Components/Feedback/Toast, loading and empty states',
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Use a toast for a brief confirmation. Keep errors beside the affected control. Pair a skeleton or spinner with a loading message, then offer a next step if the result is empty.`,
      },
    },
  },
});

export const ToastNotification = meta.story({
  name: 'Toast',
  render: Notification,
  parameters: usage(`import {
  Toast,
  ToastClose,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@sundae/design-system/components/toast';

<ToastProvider label={t('notification')}>
  <Toast defaultOpen>
    <ToastTitle>{t('saved')}</ToastTitle>
    <ToastClose>{t('close')}</ToastClose>
  </Toast>
  <ToastViewport label={t('notifications', { hotkey: '{hotkey}' })} />
</ToastProvider>;`),
});

export const SkeletonAndSpinner = meta.story({ render: Loading });
export const EmptyState = meta.story({ render: NoSongs });
