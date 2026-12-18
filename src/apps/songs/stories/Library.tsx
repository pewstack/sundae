import morning from '@sundae/first-light/morning.svg';
import peace from '@sundae/first-light/peace.svg';
import river from '@sundae/first-light/river.svg';
import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Label } from '@sundae/design-system/components/label';
import { SearchField } from '@sundae/design-system/components/search-field';
import { Switch } from '@sundae/design-system/components/switch';
import { MusicIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

const songs = [
  { id: 'morning', art: morning, key: 'G', second: 'D', tempo: 84 },
  { id: 'river', art: river, key: 'D', second: 'A', tempo: 96 },
  { id: 'peace', art: peace, key: 'A', second: 'E', tempo: 72 },
] as const;

type Song = (typeof songs)[number];

function Highlight(props: { text: string; query: string }) {
  const start = props.text.toLowerCase().indexOf(props.query);
  if (!props.query || start === -1) {
    return props.text;
  }
  const end = start + props.query.length;
  return (
    <>
      {props.text.slice(0, start)}
      <mark className="rounded-xs bg-honey-soft text-ink">{props.text.slice(start, end)}</mark>
      {props.text.slice(end)}
    </>
  );
}

const lyrics = { one: (text: string) => text, two: (text: string) => text };

function Chord(props: { chord: string; children: React.ReactNode }) {
  return (
    <span className="inline-grid gap-1">
      <span className="text-chart-chord text-primary">{props.chord}</span>
      <span>{props.children}</span>
    </span>
  );
}

function ChartPreview(props: { song: Song }) {
  const t = useTranslations('SongsLibrary');
  const [chords, setChords] = useState(true);

  return (
    <section className="grid content-start gap-5 border-t border-border pt-6 md:border-s md:border-t-0 md:ps-8 md:pt-0">
      <div className="flex items-center gap-4">
        <Avatar className="size-16 rounded-sm sm:size-20">
          <AvatarImage src={props.song.art} alt="" />
        </Avatar>
        <div>
          <h2 className="text-heading-2 text-heading">{t(`${props.song.id}.title`)}</h2>
          <p className="mt-1 text-body-sm text-subtle-foreground">
            {t('arrangement', { key: props.song.key, tempo: props.song.tempo })}
          </p>
        </div>
      </div>
      <Label className="w-fit">
        <Switch checked={chords} onCheckedChange={setChords} />
        {t('show_chords')}
      </Label>
      {(['verse', 'chorus'] as const).map((section) => (
        <div key={section} className="grid gap-2">
          <h3 className="text-label text-subtle-foreground">{t(section)}</h3>
          <p className="text-body-lg">
            {chords
              ? t.rich(`${props.song.id}.${section}`, {
                  one: (words) => <Chord chord={props.song.key}>{words}</Chord>,
                  two: (words) => <Chord chord={props.song.second}>{words}</Chord>,
                })
              : t.markup(`${props.song.id}.${section}`, lyrics)}
          </p>
        </div>
      ))}
    </section>
  );
}

export function Library(props: { initialSearch?: string }) {
  const t = useTranslations('SongsLibrary');
  const [search, setSearch] = useState(props.initialSearch ?? '');
  const [selected, setSelected] = useState<Song>(songs[0]);
  const query = search.trim().toLowerCase();
  const matches = songs.flatMap((song) => {
    const title = t(`${song.id}.title`);
    const verse = t.markup(`${song.id}.verse`, lyrics);
    const chorus = t.markup(`${song.id}.chorus`, lyrics);
    const snippet = [verse, chorus].find((line) => line.toLowerCase().includes(query));
    return snippet || title.toLowerCase().includes(query)
      ? [{ song, title, snippet: snippet ?? verse }]
      : [];
  });
  const active = matches.find((match) => match.song === selected) ?? matches[0];

  return (
    <div className="grid gap-6 wrap-anywhere">
      <header className="grid gap-2">
        <p className="flex items-center gap-2 text-label text-subtle-foreground">
          <MusicIcon
            aria-hidden="true"
            className="size-8 rounded-sm bg-app-songs/10 p-1.5 text-app-songs dark:text-on-dark"
          />
          {t('workspace')}
        </p>
        <h1 className="text-display-lg text-heading">{t('title')}</h1>
      </header>
      <SearchField label={t('search')} value={search} onChange={setSearch} />
      {active ? (
        <div className="grid gap-6 md:grid-cols-[2fr_3fr] md:gap-8">
          <div className="grid content-start gap-3">
            <output className="text-label text-subtle-foreground">
              {t('count', { count: matches.length })}
            </output>
            <ul className="grid gap-1">
              {matches.map(({ song, title, snippet }) => (
                <li key={song.id}>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-3 px-3 py-3 text-start aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                    aria-pressed={song === active.song}
                    onClick={() => {
                      setSelected(song);
                    }}
                  >
                    <Avatar className="size-11 rounded-sm">
                      <AvatarImage src={song.art} alt="" />
                    </Avatar>
                    <span className="grid flex-1 gap-1">
                      <span className="text-heading-4">
                        <Highlight text={title} query={query} />
                      </span>
                      <span className="text-body-sm font-normal">
                        <Highlight text={snippet} query={query} />
                      </span>
                    </span>
                    <Badge className="rounded-xs" variant="outline">
                      {song.key}
                    </Badge>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <ChartPreview song={active.song} />
        </div>
      ) : (
        <Empty>
          <output className="text-heading-3 text-foreground">{t('no_results')}</output>
          <Button
            variant="outline"
            onClick={() => {
              setSearch('');
            }}
          >
            {t('clear_search')}
          </Button>
        </Empty>
      )}
    </div>
  );
}
