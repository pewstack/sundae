import { Button } from '@sundae/design-system/components/button';
import { DicesIcon, Redo2Icon, RotateCcwIcon, Undo2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AvatarDesign } from './artwork';
import { defaultAvatar, randomAvatar, sameAvatar, starters } from './artwork';
import { AvatarOptions, Portrait } from './AvatarOptions';

function StartingPoints(props: { onChange: (design: AvatarDesign) => void }) {
  const t = useTranslations('AvatarEditor');
  return (
    <div className="grid justify-items-center gap-3">
      <h2 className="text-label text-subtle-foreground">{t('starters')}</h2>
      <div className="flex flex-wrap justify-center gap-2 lg:gap-3">
        {starters.map((design) => (
          <button
            type="button"
            key={design.hair}
            onClick={() => {
              props.onChange(design);
            }}
            className="size-11 cursor-pointer rounded-full hover:ring-2 hover:ring-primary hover:ring-offset-2 lg:size-12"
          >
            <Portrait
              design={design}
              alt={t('use_starter', { style: t(`options.${design.hair}`) })}
              className="size-full rounded-full"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function useAvatarHistory(initial: AvatarDesign) {
  const [history, setHistory] = useState<{
    past: AvatarDesign[];
    design: AvatarDesign;
    future: AvatarDesign[];
  }>({ past: [], design: initial, future: [] });
  const { past, design, future } = history;
  const previous = past.at(-1);
  const [next] = future;

  function handleChange(value: AvatarDesign) {
    if (!sameAvatar(value, design)) {
      setHistory({ past: [...past, design], design: value, future: [] });
    }
  }

  return {
    design,
    handleChange,
    handleUndo:
      previous &&
      (() => {
        setHistory({
          past: past.slice(0, -1),
          design: previous,
          future: [design, ...future],
        });
      }),
    handleRedo:
      next &&
      (() => {
        setHistory({
          past: [...past, design],
          design: next,
          future: future.slice(1),
        });
      }),
  };
}

function Preview(props: ReturnType<typeof useAvatarHistory>) {
  const t = useTranslations('AvatarEditor');
  return (
    <div className="sticky top-0 z-10 flex items-center justify-center gap-5 bg-background py-3 max-md:-mx-2 max-md:gap-[6vw] max-md:px-2 md:static md:flex-col md:pt-4">
      <div className="relative size-[min(42vw,22dvh)] shrink-0 md:size-[clamp(220px,29vw,264px)]">
        <svg
          aria-hidden="true"
          className="absolute -inset-x-[15%] top-0 hidden w-[130%] md:block"
          viewBox="0 0 130 100"
          fill="none"
          strokeLinecap="round"
        >
          <path stroke="#e9a23c" strokeWidth="1.8" d="M17 25L10 22M21 19L16 12M28 15L26 8" />
          <path
            fill="#f3b544"
            d="M116 69Q117 76 123 77Q116 78 115 85Q114 78 108 77Q115 76 116 69Z"
          />
          <circle fill="#59937c" cx="106" cy="87" r="1.6" />
        </svg>
        <Portrait design={props.design} alt={t('preview')} className="size-full rounded-full" />
      </div>
      <div className="grid grid-cols-2 justify-items-center gap-2 md:flex md:items-center">
        <Button
          size="icon"
          className="size-11 rounded-full"
          variant="ghost"
          aria-label={t('undo')}
          disabled={!props.handleUndo}
          onClick={props.handleUndo}
        >
          <Undo2Icon aria-hidden="true" className="size-5" />
        </Button>
        <Button
          className="min-h-11 max-md:col-span-2 max-md:row-start-1"
          variant="outline"
          onClick={() => {
            props.handleChange(randomAvatar());
          }}
        >
          <DicesIcon aria-hidden="true" className="size-5" />
          {t('shuffle')}
        </Button>
        <Button
          size="icon"
          className="size-11 rounded-full"
          variant="ghost"
          aria-label={t('redo')}
          disabled={!props.handleRedo}
          onClick={props.handleRedo}
        >
          <Redo2Icon aria-hidden="true" className="size-5" />
        </Button>
      </div>
    </div>
  );
}

export function AvatarEditor(props: {
  initial: AvatarDesign | null;
  onSave: (design: AvatarDesign) => void;
}) {
  const t = useTranslations('AvatarEditor');
  const initial = props.initial ?? defaultAvatar;
  const history = useAvatarHistory(initial);

  return (
    <>
      <div className="mt-2 grid md:mt-4 md:grid-cols-[40%_1fr] md:grid-rows-[auto_1fr] md:gap-x-10 lg:gap-x-16">
        <Preview {...history} />
        <div className="min-w-0 md:col-start-2 md:row-span-2 md:row-start-1">
          <AvatarOptions design={history.design} onChange={history.handleChange} />
        </div>
        <div className="mt-6 md:mt-3">
          <StartingPoints onChange={history.handleChange} />
        </div>
      </div>
      <footer className="sticky bottom-0 z-10 mt-6 border-t border-border bg-background py-3 max-md:-mx-2 max-md:px-2 md:static md:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              history.handleChange(initial);
            }}
            disabled={sameAvatar(history.design, initial)}
          >
            <RotateCcwIcon aria-hidden="true" />
            {t('reset')}
          </Button>
          <Button
            size="lg"
            onClick={() => {
              props.onSave(history.design);
            }}
          >
            {t('save')}
          </Button>
        </div>
      </footer>
    </>
  );
}
