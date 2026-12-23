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
import { useEffect, useEffectEvent } from 'react';
import { useTranslations } from 'use-intl';

export type LeaveEditor = (action: () => void) => void;

export function useOrderNavigation(options: {
  active: boolean;
  guardLinks: boolean;
  onClose: () => void;
  leave: LeaveEditor;
}) {
  const follow = useEffectEvent((proceed: () => void) => {
    options.leave(() => {
      // The discarded editor and its guards must be gone before replaying a link.
      requestAnimationFrame(proceed);
    });
  });
  const close = useEffectEvent(options.onClose);
  useEffect(() => {
    function navigate(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (link && !link.hasAttribute('download') && (!link.target || link.target === '_self')) {
        event.preventDefault();
        event.stopPropagation();
        follow(() => {
          link.click();
        });
      }
    }
    function hostNavigation(event: Event) {
      if (!event.defaultPrevented && event instanceof CustomEvent) {
        const detail: unknown = event.detail;
        if (detail && typeof detail === 'object' && 'proceed' in detail) {
          const { proceed } = detail;
          if (typeof proceed === 'function') {
            event.preventDefault();
            follow(() => {
              proceed();
            });
          }
        }
      }
    }

    // Use browser entry indices, never router state or extra history entries.
    // Some browser-initiated same-document traversals cannot be cancelled.
    let restore: { from: string; delta: number } | undefined;
    function traverse(event: NavigateEvent) {
      const current = window.navigation.currentEntry;
      if (
        !current ||
        restore ||
        event.defaultPrevented ||
        event.navigationType !== 'traverse' ||
        !event.destination.sameDocument
      ) {
        return;
      }
      const delta = event.destination.index - current.index;
      if (!delta) {
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
        follow(() => {
          window.history.go(delta);
        });
      } else {
        restore = { from: current.key, delta };
      }
    }
    function restoreEntry(event: PopStateEvent) {
      if (!restore) {
        return;
      }
      event.stopImmediatePropagation();
      const { from, delta } = restore;
      if (window.navigation.currentEntry?.key === from) {
        restore = undefined;
        follow(() => {
          window.history.go(delta);
        });
      } else {
        window.history.go(-delta);
      }
    }
    function escape(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !event.isComposing &&
        !document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')
      ) {
        event.preventDefault();
        close();
      }
    }
    if (options.active) {
      document.addEventListener('keydown', escape);
    }
    if (options.guardLinks) {
      document.addEventListener('click', navigate, true);
      document.addEventListener('sundae:before-navigate', hostNavigation);
      window.navigation?.addEventListener('navigate', traverse);
      window.addEventListener('popstate', restoreEntry, true);
    }
    return () => {
      document.removeEventListener('click', navigate, true);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('sundae:before-navigate', hostNavigation);
      window.navigation?.removeEventListener('navigate', traverse);
      window.removeEventListener('popstate', restoreEntry, true);
    };
  }, [options.active, options.guardLinks]);
}

export function OrderConfirmation(props: {
  removal?: string;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations('Planner');
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.onKeep();
        }
      }}
    >
      <AlertDialogContent data-private="">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {props.removal ? t('remove_item') : t('discard_title')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {props.removal ? t('confirm_remove', { name: props.removal }) : t('discard_hint')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline">{t(props.removal ? 'close' : 'keep_editing')}</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button variant="destructive" onClick={props.onConfirm}>
              {t(props.removal ? 'remove_item' : 'discard_changes')}
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
