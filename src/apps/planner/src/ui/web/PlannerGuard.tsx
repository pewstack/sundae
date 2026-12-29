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
import { Activity, createContext, use, useEffect, useEffectEvent, useId, useReducer } from 'react';
import { useTranslations } from 'use-intl';
import type { Editor } from './useOrderEditor';

export type LeaveEditor = (action: () => void) => void;

function useGuardedNavigation(options: { enabled: boolean; leave: LeaveEditor }) {
  const follow = useEffectEvent((proceed: () => void) => {
    options.leave(() => {
      // The discarded editor and its guards must be gone before replaying a link.
      requestAnimationFrame(proceed);
    });
  });
  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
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
    if (options.enabled) {
      window.addEventListener('beforeunload', beforeUnload);
      document.addEventListener('click', navigate, true);
      document.addEventListener('sundae:before-navigate', hostNavigation);
      window.navigation?.addEventListener('navigate', traverse);
      window.addEventListener('popstate', restoreEntry, true);
    }
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', navigate, true);
      document.removeEventListener('sundae:before-navigate', hostNavigation);
      window.navigation?.removeEventListener('navigate', traverse);
      window.removeEventListener('popstate', restoreEntry, true);
    };
  }, [options.enabled]);
}

export function PlannerConfirmation(props: {
  removal?: string;
  onAnswer: (confirmed: boolean) => void;
}) {
  const t = useTranslations('Planner');
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.onAnswer(false);
        }
      }}
    >
      {/* The editor's modal resumes on reconnect while this prompt is still open. */}
      <AlertDialogContent data-private="" data-radix-aria-hidden-exclude="">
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
            <Button
              variant="destructive"
              onClick={() => {
                props.onAnswer(true);
              }}
            >
              {t(props.removal ? 'remove_item' : 'discard_changes')}
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type GuardedDialog = {
  id: string;
  pending: boolean;
  onDiscard: () => void;
  confirmation?: { proceed?: () => void };
};

type DialogUpdate =
  | { id: string; type: 'edit'; onDiscard: () => void }
  | { id: string; type: 'confirm'; proceed?: () => void }
  | { id: string; type: 'saving' | 'ready' | 'close' | 'detach' };

function DialogGuard(
  props: GuardedDialog & { disconnected?: boolean; dispatch: React.Dispatch<DialogUpdate> },
) {
  useGuardedNavigation({
    enabled: true,
    leave: (proceed) => {
      props.dispatch({ id: props.id, type: 'confirm', proceed });
    },
  });
  return (
    props.confirmation && (
      <PlannerConfirmation
        key={String(props.disconnected)}
        onAnswer={(confirmed) => {
          if (confirmed) {
            props.onDiscard();
            props.confirmation?.proceed?.();
          } else {
            props.dispatch({ id: props.id, type: 'ready' });
          }
        }}
      />
    )
  );
}

function useDialogState(disconnected: boolean) {
  const [dialog, dispatch] = useReducer((current: GuardedDialog | null, update: DialogUpdate) => {
    if (update.type === 'edit') {
      return { id: update.id, pending: false, onDiscard: update.onDiscard };
    }
    // Activity detaches effects on disconnect. Explicit close and save results
    // still apply, but only to the dialog that started the request.
    if (current?.id !== update.id || (update.type === 'detach' && disconnected)) {
      return current;
    }
    if (update.type === 'close' || update.type === 'detach') {
      return null;
    }
    if (update.type === 'confirm') {
      return current.pending ? current : { ...current, confirmation: { proceed: update.proceed } };
    }
    return { ...current, pending: update.type === 'saving', confirmation: undefined };
  }, null);
  return { dialog, dispatch };
}

const DialogContext = createContext<ReturnType<typeof useDialogState> | undefined>(undefined);

export function useDialogGuard(onDiscard: () => void) {
  const local = useDialogState(false);
  const { dialog, dispatch } = use(DialogContext) ?? local;
  const id = useId();
  const dirty = dialog?.id === id;

  useEffect(
    () => () => {
      if (dirty) {
        dispatch({ id, type: 'detach' });
      }
    },
    [dirty, dispatch, id],
  );

  function dismiss() {
    if (dirty) {
      dispatch({ id, type: 'confirm' });
    } else {
      onDiscard();
    }
  }

  function markDirty() {
    if (!dirty) {
      dispatch({
        id,
        type: 'edit',
        onDiscard: () => {
          dispatch({ id, type: 'close' });
          onDiscard();
        },
      });
    }
  }

  async function submit<T>(request: Promise<T>) {
    // An untouched form still needs protection while its request is in flight.
    markDirty();
    dispatch({ id, type: 'saving' });
    const result = await request;
    dispatch({ id, type: !dirty || result === 'ok' ? 'close' : 'ready' });
    return result;
  }

  const confirmation = local.dialog && <DialogGuard {...local.dialog} dispatch={dispatch} />;
  return { dirty, pending: dirty && dialog.pending, markDirty, dismiss, submit, confirmation };
}

// Keep the guard above the suspended form and its focus trap.
export function GuardedActivity(props: { disconnected: boolean; children: React.ReactNode }) {
  const state = useDialogState(props.disconnected);
  return (
    <DialogContext value={state}>
      <Activity mode={props.disconnected ? 'hidden' : 'visible'}>{props.children}</Activity>
      {state.dialog && (
        <DialogGuard
          {...state.dialog}
          dispatch={state.dispatch}
          disconnected={props.disconnected}
        />
      )}
    </DialogContext>
  );
}

export function OrderGuard(props: {
  editor: Editor;
  disconnected: boolean;
  children: React.ReactNode;
}) {
  const { editor } = props;
  useGuardedNavigation({
    enabled: editor.dirty || editor.pending,
    leave: (action) => {
      editor.leave(action, { navigation: true });
    },
  });
  const close = useEffectEvent(editor.handleClose);
  const active = !props.disconnected && (editor.pending || Boolean(editor.draft));
  useEffect(() => {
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
    if (active) {
      document.addEventListener('keydown', escape);
    }
    return () => {
      document.removeEventListener('keydown', escape);
    };
  }, [active]);

  return (
    <>
      <GuardedActivity disconnected={props.disconnected}>{props.children}</GuardedActivity>
      {editor.confirmation?.navigation && (
        // Remount above the phone editor's focus trap when it resumes.
        <PlannerConfirmation key={String(props.disconnected)} onAnswer={editor.handleAnswer} />
      )}
    </>
  );
}
