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
    <div className="grid max-w-md gap-4">
      <output className="flex items-center gap-2 text-label">
        <Spinner />
        {t('loading')}
      </output>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="grid flex-1 gap-2">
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
  title: 'Components/Feedback/States',
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Keep transient confirmations in a toast with a close action. Translate the provider and viewport labels and place the viewport inside the current Surface. Leave essential errors visible in the form.

Use a skeleton if the layout is known. Pair decorative loading elements with a message or \`aria-busy\`. Show an empty state only after the request completes and tell people how to add the first record.`,
      },
    },
  },
});

export const ToastNotification = meta.story({ render: Notification });
export const SkeletonAndSpinner = meta.story({ render: Loading });
export const EmptyState = meta.story({ render: NoSongs });
