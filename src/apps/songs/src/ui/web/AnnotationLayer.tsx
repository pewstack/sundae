import { Button } from '@sundae/design-system/components/button';
import { CheckIcon } from 'lucide-react';
import { createContext, use, useState } from 'react';
import { useTranslations } from 'use-intl';
import { applyAnnotation, colors } from '../../Annotations';
import type { Annotation, AnnotationEdit, Ink, Mark } from '../../Annotations';
import type { ChartTarget, DownloadHost } from '../../contracts';

type Save = (edit: AnnotationEdit) => ReturnType<DownloadHost['saveAnnotation']>;
export const AnnotationContext = createContext<{
  items: Annotation[];
  save: Save;
} | null>(null);

function useLayer(props: { items?: Annotation[]; onSave?: Save }) {
  const parent = use(AnnotationContext);
  const save = props.onSave ?? parent?.save;
  const [local, setLocal] = useState<{ base?: Annotation[]; items: Annotation[] }>();
  const items = local && local.base === props.items ? local.items : (props.items ?? []);
  if (!save) {
    return null;
  }
  async function change(edit: AnnotationEdit) {
    const status = await save?.(edit);
    if (status === 'ok') {
      setLocal({ base: props.items, items: applyAnnotation(items, edit) });
    }
    return status ?? 'unavailable';
  }
  return { items, save: change };
}

export function AnnotationLayer(props: {
  items?: Annotation[];
  onSave?: Save;
  children: React.ReactNode;
}) {
  const value = useLayer(props);
  return <AnnotationContext value={value}>{props.children}</AnnotationContext>;
}

export function useAnnotationSave(chart: ChartTarget) {
  const t = useTranslations('Songs');
  const layer = use(AnnotationContext);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  async function save(mark: Mark | null, existing?: Annotation) {
    if (!layer) {
      return false;
    }
    setPending(true);
    const status = await layer
      .save({
        chart,
        previous: existing?.token ?? null,
        id: existing?.id ?? crypto.randomUUID(),
        token: crypto.randomUUID(),
        mark,
      })
      .catch(() => 'failed');
    setPending(false);
    if (status === 'ok') {
      setError(undefined);
      return true;
    }
    setError(t(status === 'conflict' ? 'annotation_conflict' : 'annotation_failed'));
    return false;
  }
  return { save, pending, error };
}

export const inks = { amber: '#f59e0b', blue: '#2563eb', red: '#e11d48' };

export function InkPicker(props: { color: Ink; onChange: (color: Ink) => void }) {
  const t = useTranslations('Songs');
  return (
    <div className="flex items-center gap-1">
      {colors.map((color) => (
        <Button
          key={color}
          variant="ghost"
          size="icon"
          aria-label={t(color)}
          title={t(color)}
          aria-pressed={props.color === color}
          onClick={() => {
            props.onChange(color);
          }}
        >
          <span
            className="grid size-5 place-items-center rounded-full"
            style={{ backgroundColor: inks[color] }}
          >
            {color === props.color && <CheckIcon aria-hidden="true" className="text-black" />}
          </span>
        </Button>
      ))}
    </div>
  );
}
