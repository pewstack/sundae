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
import { churchesSection } from '@/libs/AppMenus';
import { setActiveChurchAction } from '@/libs/ChurchActions';
import { usePathname, useRouter } from '@/libs/I18nNavigation';

const ChurchSwitchContext = createContext<((churchId: string) => Promise<void>) | null>(null);

export function useChurchSwitch() {
  const changeChurch = use(ChurchSwitchContext);
  if (!changeChurch) {
    throw new Error('Church switching requires a dashboard workspace');
  }
  return changeChurch;
}

function useSwitchHandler(appId?: string) {
  const router = useRouter();
  const pathname = usePathname();
  const [requested, setRequested] = useState<string>();
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState(false);

  async function switchTo(churchId: string) {
    if (switching) {
      return;
    }
    setSwitching(true);
    try {
      const landing = await setActiveChurchAction({ churchId, appId });
      if (landing) {
        router.replace(landing);
      } else if (pathname.startsWith(`${churchesSection.path}/`)) {
        router.replace(`${churchesSection.path}/${churchId}`);
      }
    } catch {
      setFailed(true);
    }
    setSwitching(false);
  }

  async function requestSwitch(churchId: string) {
    if (document.querySelector('[data-slot="workspace-content"] [data-unsaved="true"]')) {
      setRequested(churchId);
      return;
    }
    await switchTo(churchId);
  }
  return { requestSwitch, requested, failed, setRequested, setFailed, switchTo };
}

export function ChurchSwitch(props: { appId?: string; children: React.ReactNode }) {
  const t = useTranslations('DashboardLayout');
  const { requestSwitch, requested, failed, setRequested, setFailed, switchTo } = useSwitchHandler(
    props.appId,
  );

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
