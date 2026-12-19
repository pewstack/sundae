import { Avatar, AvatarImage } from '@sundae/ui-web/components/avatar';
import { Button } from '@sundae/ui-web/components/button';
import { ChevronLeftIcon, ListMusicIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Part, Song } from './Model';

export type MusicSelection = {
  library: string;
  parts: Part[];
  setName?: string;
  onClose: () => void;
};

export function SelectionHeader(props: MusicSelection & { title: string }) {
  const t = useTranslations('SongsAccess');
  const first = props.parts[0]?.song;
  return (
    <header className="flex items-center gap-3 print:hidden">
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        onClick={props.onClose}
        aria-label={t('back')}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-5" />
      </Button>
      {props.setName || !first ? (
        <ListMusicIcon
          aria-hidden="true"
          className="size-12 shrink-0 rounded-sm bg-accent p-3 text-primary max-sm:hidden"
        />
      ) : (
        <Avatar className="size-12 rounded-sm max-sm:hidden">
          <AvatarImage alt="" src={first.art} />
        </Avatar>
      )}
      <div>
        <h1 className="text-heading-2 text-heading">{props.title}</h1>
        <p className="text-body-sm text-subtle-foreground">
          {props.library} · {props.setName ?? first?.title}
        </p>
      </div>
    </header>
  );
}

export function Credits(props: { song: Song }) {
  const credits = new Set(
    [
      props.song.writers,
      props.song.artist,
      props.song.translator,
      props.song.publisher,
      props.song.catalog,
      props.song.notice,
    ].filter(Boolean),
  );
  return (
    credits.size > 0 && (
      <p className="text-caption text-subtle-foreground">{[...credits].join(' · ')}</p>
    )
  );
}

export function usePartSelection(parts: Part[]) {
  const [excluded, setExcluded] = useState<number[]>([]);
  return parts.map((part, index) => ({
    ...part,
    number: index + 1,
    included: !excluded.includes(index),
    handleInclude: (checked: boolean | 'indeterminate') => {
      setExcluded(checked ? excluded.filter((n) => n !== index) : [...excluded, index]);
    },
  }));
}

export function shareable(song: Song) {
  return song.rights === 'original' || song.rights === 'public';
}
