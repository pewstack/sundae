'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@sundae/design-system/components/alert-dialog';
import { Button } from '@sundae/design-system/components/button';
import { useTranslations } from 'next-intl';
import { createContext, use, useState } from 'react';
import { setActiveChurchAction } from '@/libs/ChurchActions';
import { requestWorkspaceSwitch } from '@/libs/GuardedNavigation';
import { useRouter } from '@/libs/I18nNavigation';

const ChurchSwitchContext = createContext<((churchId: string) => Promise<void>) | null>(null);

export function useChurchSwitch() {
  const changeChurch = use(ChurchSwitchContext);
  if (!changeChurch) {
    throw new Error('Church switching requires a dashboard workspace');
  }
  return changeChurch;
}

function useSwitchHandler(options: { organizationRoot: string | null; appId?: string }) {
  const router = useRouter();
  const [requested, setRequested] = useState<string>();
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState(false);

  async function switchTo(churchId: string) {
    if (switching) {
      return;
    }
    setSwitching(true);
    try {
      const landing = await setActiveChurchAction({ churchId, appId: options.appId });
      // Settings own their URL. A church in the same organization leaves it
      // alone, so only the page's own notion of the active church changes.
      const { organizationRoot } = options;
      if (!options.appId && organizationRoot && landing.startsWith(`${organizationRoot}/`)) {
        router.refresh();
      } else {
        router.push(landing);
      }
    } catch {
      setFailed(true);
    }
    setSwitching(false);
  }

  async function requestSwitch(churchId: string) {
    await requestWorkspaceSwitch(
      async () => {
        await switchTo(churchId);
      },
      () => {
        setRequested(churchId);
      },
    );
  }
  return { requestSwitch, requested, failed, setRequested, setFailed, switchTo };
}

export function ChurchSwitch(props: {
  organizationRoot: string | null;
  appId?: string;
  children: React.ReactNode;
}) {
  const t = useTranslations('DashboardLayout');
  const { requestSwitch, requested, failed, setRequested, setFailed, switchTo } =
    useSwitchHandler(props);

  return (
    <ChurchSwitchContext value={requestSwitch}>
      {props.children}
      <AlertDialog
        open={Boolean(requested) || failed}
        onOpenChange={(open) => {
          if (!open) {
            setRequested(undefined);
            setFailed(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{failed ? t('switch_failed') : t('discard_title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {failed ? t('church_unavailable') : t('discard_message')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button variant="outline">{t('stay')}</Button>
            </AlertDialogCancel>
            {requested && !failed && (
              <AlertDialogAction asChild>
                <Button
                  onClick={async () => {
                    await switchTo(requested);
                  }}
                >
                  {t('discard_switch')}
                </Button>
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ChurchSwitchContext>
  );
}
