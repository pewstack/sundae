import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { KeyboardIcon, XIcon } from 'lucide-react';
import { use, useState } from 'react';
import { useTranslations } from 'use-intl';
import {
  actionFor,
  bindKey,
  defaultShortcuts,
  readShortcuts,
  stageActions,
  stageKey,
} from '../../Shortcuts';
import type { Shortcuts, StageAction } from '../../Shortcuts';
import { RecordingContext } from './Practice';

function pressedKey(event: React.KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  ) {
    return null;
  }
  return stageKey(event.key);
}

export function stageShortcut(event: React.KeyboardEvent, shortcuts: Shortcuts) {
  const { target } = event;
  const key = pressedKey(event);
  if (
    !key ||
    !(target instanceof Element) ||
    !event.currentTarget.contains(target) ||
    target.closest('input, textarea, select, [contenteditable], [role="slider"]') ||
    ((key === 'Space' || key === 'Enter') && target.closest('button, a'))
  ) {
    return null;
  }
  const action = actionFor(shortcuts, key);
  if (action) {
    event.preventDefault();
  }
  return event.repeat && action !== 'scroll_up' && action !== 'scroll_down' ? undefined : action;
}

export function useShortcuts() {
  const user = use(RecordingContext)?.scope.userId;
  const storageKey = `sundae.songs.shortcuts.${user}`;
  const [shortcuts, setShortcuts] = useState(() => {
    try {
      return readShortcuts(JSON.parse(localStorage.getItem(storageKey) ?? 'null'));
    } catch {
      return defaultShortcuts;
    }
  });
  const [failed, setFailed] = useState(false);
  function save(next: Shortcuts) {
    setShortcuts(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return { shortcuts, failed, save };
}

export function StageKeyboard(props: ReturnType<typeof useShortcuts> & { onClose: () => void }) {
  const t = useTranslations('Songs');
  const [test, setTest] = useState('');
  const action = actionFor(props.shortcuts, test);
  const result = action ? t(action) : t('shortcut_empty');
  function capture(event: React.KeyboardEvent, binding?: StageAction) {
    const key = pressedKey(event);
    if (key) {
      event.preventDefault();
      if (binding) {
        props.save(bindKey(props.shortcuts, { action: binding, key }));
      } else {
        setTest(key);
      }
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          size="icon"
          className="size-11"
          variant="ghost"
          aria-label={t('stage_keyboard')}
          title={t('stage_keyboard')}
        >
          <KeyboardIcon aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          props.onClose();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('stage_keyboard')}</DialogTitle>
          <DialogDescription>{t('shortcut_hint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1 rounded-md border border-border p-3">
          <Field label={t('shortcut_test')}>
            <Input
              readOnly
              value={test}
              placeholder={t('shortcut_press')}
              onKeyDown={(event) => {
                capture(event);
              }}
            />
          </Field>
          <output className="text-body-sm text-primary">
            {test ? result : t('shortcut_test_hint')}
          </output>
        </div>
        <div className="grid gap-1">
          {stageActions.map((item) => (
            <div key={item} className="flex items-center gap-1">
              <Label className="flex-1 justify-between">
                {t(item)}
                <Input
                  className="h-11 w-26 shrink-0 text-center"
                  readOnly
                  placeholder={t('shortcut_empty')}
                  value={props.shortcuts[item]}
                  onKeyDown={(event) => {
                    capture(event, item);
                  }}
                />
              </Label>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                disabled={!props.shortcuts[item]}
                aria-label={t('shortcut_clear', { action: t(item) })}
                onClick={() => {
                  props.save(bindKey(props.shortcuts, { action: item, key: '' }));
                }}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
        {props.failed && <p role="alert">{t('shortcut_failed')}</p>}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              props.save(defaultShortcuts);
            }}
          >
            {t('reset')}
          </Button>
          <DialogClose asChild>
            <Button>{t('close')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
