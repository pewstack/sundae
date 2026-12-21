import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@sundae/design-system/components/alert-dialog';
import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  CopyIcon,
  EllipsisIcon,
  GripVerticalIcon,
  PlusIcon,
  Repeat2Icon,
  Trash2Icon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { createSection } from '../../ChartStructure';
import type { SongSection } from '../../ChartStructure';
import { editSections, isChorus } from '../../SectionEdits';
import type { SectionEdit } from '../../SectionEdits';
import { SectionMarker } from './Chart';

export type StructureProps = {
  sections: SongSection[];
  active: number;
  onSelect: (index: number) => void;
  onChange: (sections: SongSection[], index: number) => void;
};

const common = ['verse_heading', 'chorus', 'bridge'] as const;
const other = ['intro', 'pre_chorus', 'instrumental', 'final_chorus', 'ending'] as const;
type Part = (typeof common)[number] | (typeof other)[number];

function useSections(props: StructureProps) {
  const t = useTranslations('Songs');
  const { active, sections } = props;
  const [blocked, setBlocked] = useState<string>();

  function name(part: Part) {
    if (part !== 'verse_heading') {
      return t(part);
    }
    let number = 1;
    while (sections.some((item) => item.title === t('numbered_verse', { number }))) {
      number += 1;
    }
    return t('numbered_verse', { number });
  }
  function makeSection(part: Part) {
    const kind = { verse_heading: 'verse', final_chorus: 'chorus' } as const;
    return createSection(
      part === 'verse_heading' || part === 'final_chorus' ? kind[part] : part,
      name(part),
    );
  }
  function add(part: Part) {
    props.onChange([...sections, makeSection(part)], sections.length);
  }
  function apply(edit: SectionEdit) {
    const result = editSections(sections, edit);
    if (result && 'blocked' in result) {
      setBlocked(result.blocked);
    } else if (result) {
      props.onChange(result.sections, result.active);
    }
  }
  function rename(part: Part) {
    const current = sections[active];
    if (!current) {
      return;
    }
    if (part === 'verse_heading' && current.title.startsWith(t(part))) {
      return;
    }
    const next = makeSection(part);
    if (next.title !== current.title) {
      apply({ type: 'rename', index: active, replacement: next });
    }
  }
  const chorus = sections.findLast(isChorus);
  function repeat() {
    if (chorus) {
      props.onChange(
        [...sections, { title: chorus.title, start: '{chorus}', lines: [] }],
        sections.length,
      );
    }
  }
  const warning = blocked !== undefined && (
    <AlertDialog
      open
      onOpenChange={() => {
        setBlocked(undefined);
      }}
    >
      <AlertDialogContent data-private="">
        <AlertDialogTitle>{t('chorus_link_title')}</AlertDialogTitle>
        <AlertDialogDescription>{t('chorus_link_hint', { name: blocked })}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button>{t('close')}</Button>
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { add, apply, rename, repeat: chorus ? repeat : undefined, warning };
}

function SectionTypes(props: {
  more?: boolean;
  onRepeat?: () => void;
  onChoose: (part: Part) => void;
}) {
  const t = useTranslations('Songs');
  return (
    <DropdownMenuContent align="start">
      {(props.more ? other : [...common, ...other]).map((part) => (
        <DropdownMenuItem
          key={part}
          onSelect={() => {
            props.onChoose(part);
          }}
        >
          <SectionMarker title={t(part)} />
          {t(part)}
        </DropdownMenuItem>
      ))}
      {props.onRepeat && (
        <DropdownMenuItem onSelect={props.onRepeat}>
          <Repeat2Icon aria-hidden="true" />
          {t('repeat_chorus')}
        </DropdownMenuItem>
      )}
    </DropdownMenuContent>
  );
}

export function StructureList(props: StructureProps) {
  const t = useTranslations('Songs');
  const { add, apply, repeat, warning } = useSections(props);
  return (
    <aside
      aria-label={t('structure')}
      className="min-w-0 border-border pt-4 @5xl/workspace:overflow-y-auto @5xl/workspace:border-e @5xl/workspace:pe-4"
    >
      <h2 className="mb-3 ps-1 text-heading-3 text-heading @max-5xl/workspace:sr-only">
        {t('structure')}
      </h2>
      <div className="flex items-center gap-1 overflow-x-auto @5xl/workspace:flex-col @5xl/workspace:items-stretch">
        {props.sections.map((section, index) => (
          <Button
            key={index}
            variant="ghost"
            className="shrink-0 justify-start gap-2 px-1.5 text-start aria-pressed:bg-player aria-pressed:text-foreground"
            aria-pressed={props.active === index}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData('application/x-sundae-section', String(index));
              event.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes('application/x-sundae-section')) {
                event.preventDefault();
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              const from = event.dataTransfer.getData('application/x-sundae-section');
              if (from) {
                apply({ type: 'move', index: Number(from), to: index });
              }
            }}
            onClick={() => {
              props.onSelect(index);
            }}
          >
            <GripVerticalIcon aria-hidden="true" className="cursor-grab text-subtle-foreground" />
            <SectionMarker title={section.title} />
            {section.repeatOf !== undefined && <Repeat2Icon aria-hidden="true" />}
            <span className="truncate">{section.title}</span>
          </Button>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="shrink-0 @5xl/workspace:mt-1">
              <PlusIcon aria-hidden="true" />
              {t('add_section')}
            </Button>
          </DropdownMenuTrigger>
          <SectionTypes onChoose={add} onRepeat={repeat} />
        </DropdownMenu>
      </div>
      {warning}
    </aside>
  );
}

export function SectionActions(props: StructureProps) {
  const t = useTranslations('Songs');
  const { apply, rename, warning } = useSections(props);
  const { sections, active } = props;
  const section = sections[active];
  if (!section) {
    return null;
  }
  return (
    <div className="flex min-w-0 items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="me-auto min-w-0 gap-2 ps-0 text-chart-section text-heading uppercase"
            disabled={section.repeatOf !== undefined}
            aria-label={t('section_type', { name: section.title })}
          >
            <SectionMarker title={section.title} />
            <span className="truncate">{section.title}</span>
            {section.repeatOf === undefined ? (
              <ChevronDownIcon aria-hidden="true" />
            ) : (
              <Repeat2Icon aria-hidden="true" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <SectionTypes onChoose={rename} />
      </DropdownMenu>
      <Button
        size="icon"
        variant="ghost"
        aria-label={t('duplicate_section')}
        title={t('duplicate_section')}
        disabled={section.repeatOf === -1}
        onClick={() => {
          apply({ type: 'duplicate', index: active });
        }}
      >
        <CopyIcon aria-hidden="true" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" aria-label={t('section_options')}>
            <EllipsisIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            disabled={!active}
            onSelect={() => {
              apply({ type: 'move', index: active, to: active - 1 });
            }}
          >
            <ArrowUpIcon aria-hidden="true" />
            {t('move_up')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={active === sections.length - 1}
            onSelect={() => {
              apply({ type: 'move', index: active, to: active + 1 });
            }}
          >
            <ArrowDownIcon aria-hidden="true" />
            {t('move_down')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={sections.length === 1}
            variant="destructive"
            onSelect={() => {
              apply({ type: 'delete', index: active });
            }}
          >
            <Trash2Icon aria-hidden="true" />
            {t('delete_section')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {warning}
    </div>
  );
}

export function AddSections(props: StructureProps) {
  const t = useTranslations('Songs');
  const { add, repeat } = useSections(props);
  return (
    <div className="mt-5">
      <h2 className="mb-2 text-heading-3 text-heading">{t('add_section')}</h2>
      <div className="grid grid-cols-2 gap-2 @md/score:flex @md/score:flex-wrap">
        {common.map((part) => (
          <Button
            key={part}
            variant="outline"
            onClick={() => {
              add(part);
            }}
          >
            <SectionMarker title={t(part)} />
            <PlusIcon aria-hidden="true" />
            {t(part)}
          </Button>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              {t('more')}
              <ChevronDownIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <SectionTypes more onChoose={add} onRepeat={repeat} />
        </DropdownMenu>
      </div>
    </div>
  );
}
