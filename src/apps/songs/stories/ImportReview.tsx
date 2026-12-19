import word from '@sundae/first-light/word.svg';
import { Alert, AlertTitle } from '@sundae/ui-web/components/alert';
import { Badge } from '@sundae/ui-web/components/badge';
import { Button } from '@sundae/ui-web/components/button';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { Label } from '@sundae/ui-web/components/label';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import { RadioGroup, RadioGroupItem } from '@sundae/ui-web/components/radio-group';
import { Textarea } from '@sundae/ui-web/components/textarea';
import { ArrowLeftIcon, CheckIcon, PencilLineIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Chart } from './Chart';
import { SongFields, UsageRights } from './Details';
import type { ImportSource } from './ImportChart';
import { keys, plainLyrics, shift } from './Model';
import type { Arrangement, Song } from './Model';

// A copied chord row uses character offsets in the following lyric line.
function alignChords(text: string) {
  const lines = text.replaceAll('\r', '').replaceAll('\u00A0', ' ').split('\n');
  const chordRow =
    /^\s*(?:[A-G][#♯b♭]?(?:maj|min|dim|aug|sus|add|m)?\d*(?:\/[A-G][#♯b♭]?)?(?:\s+|$))+$/u;
  const result = [];
  for (let i = 0; i < lines.length; i += 1) {
    const row = lines[i] ?? '';
    let lyric = lines[i + 1];
    if (!lyric || !chordRow.test(row) || chordRow.test(lyric) || lyric.startsWith('{')) {
      result.push(row);
      continue;
    }
    for (const chord of [...row.matchAll(/\S+/gu)].toReversed()) {
      lyric = `${lyric.slice(0, chord.index)}[${chord[0]}]${lyric.slice(chord.index)}`;
    }
    result.push(lyric);
    i += 1;
  }
  return result.join('\n');
}

function readChart(props: { source: ImportSource; language: string; name: string }) {
  const source = alignChords(props.source.text);
  const fields = new Map(
    [...source.matchAll(/^\{([\w-]+):\s*([^}]*)\}/gmu)].map(([, field, value]) => [
      field,
      value?.trim(),
    ]),
  );
  const firstLine = plainLyrics(source).split('\n')[0] ?? '';
  const arrangement: Arrangement = {
    id: crypto.randomUUID(),
    name: props.name,
    source,
    key: shift(fields.get('key') ?? 'G', 0),
    tempo: Number(fields.get('tempo')) || 90,
    meter: fields.get('time') ?? '4/4',
    seconds: 180,
    capo: Number(fields.get('capo')) || 0,
    revisions: [],
  };
  const song: Song = {
    id: crypto.randomUUID(),
    title: fields.get('title') ?? fields.get('t') ?? firstLine,
    artist: fields.get('artist') ?? '',
    writers: fields.get('composer') ?? fields.get('writer') ?? '',
    notice: fields.get('copyright'),
    art: word,
    language: props.language,
    rights: 'unverified',
    tags: [],
    collections: [],
    files: props.source.file
      ? [
          {
            ...props.source.file,
            id: crypto.randomUUID(),
            private: true,
            arrangementId: arrangement.id,
          },
        ]
      : [],
    url: props.source.file?.url,
    arrangements: [],
  };
  return { song, arrangement };
}

function firstChord(source: string) {
  return source.match(/\[([^\]]+)\]/u)?.[1] ?? '';
}

function ReviewPane(props: { label: string; original?: boolean; children: React.ReactNode }) {
  return (
    <section
      aria-label={props.label}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users scroll each pane independently.
      tabIndex={0}
      className={`max-h-72 overflow-auto rounded-md border border-border p-4 ${props.original ? 'grid gap-3 bg-muted' : 'bg-card'}`}
    >
      {props.children}
    </section>
  );
}

function Compare(props: {
  original: ImportSource;
  arrangement: Arrangement;
  onChange: (value: Arrangement) => void;
  confirmed: string;
  onConfirm: (chord: string) => void;
}) {
  const t = useTranslations('SongsImport');
  const [edit, setEdit] = useState(false);
  const part = props.arrangement;
  const chord = firstChord(part.source);
  const [correction, setCorrection] = useState(chord);
  const pages = props.original.text.split(/\n(?=\{start_of_chorus:)/u);

  function confirm() {
    const symbol = correction.trim();
    props.onChange({ ...part, source: part.source.replace(`[${chord}]`, () => `[${symbol}]`) });
    props.onConfirm(symbol);
  }
  return (
    <div className="grid gap-4">
      <div className="grid gap-5 sm:grid-cols-2">
        <section className="grid min-w-0 content-start gap-3">
          <h2 className="flex min-h-11 flex-wrap items-center gap-2 text-heading-3 text-heading">
            {t('original_label')}
            {props.original.conversion && <Badge variant="secondary">{t('fixed')}</Badge>}
          </h2>
          <ReviewPane label={t('original_label')} original>
            {props.original.conversion ? (
              pages.map(
                (page, index) =>
                  page && (
                    <div key={page} className="rounded-xs bg-card p-4 shadow-raised">
                      <p className="mb-2 border-b border-border pb-2 text-end text-caption text-subtle-foreground">
                        {t('page', { number: index + 1 })}
                      </p>
                      <div className="font-serif">
                        <Chart source={page} from={part.key} size={15} />
                      </div>
                    </div>
                  ),
              )
            ) : (
              <pre className="font-mono text-mono-md whitespace-pre-wrap">
                {props.original.text}
              </pre>
            )}
          </ReviewPane>
        </section>
        <section className="grid min-w-0 content-start gap-3">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
            <h2 className="text-heading-3 text-heading">{t('preview')}</h2>
            <Button
              size="sm"
              variant="outline"
              aria-pressed={edit}
              onClick={() => {
                setEdit(!edit);
              }}
            >
              <PencilLineIcon aria-hidden="true" />
              {edit ? t('show_preview') : t('edit_chart')}
            </Button>
          </div>
          {edit ? (
            <Field label={t('chart_text')}>
              <Textarea
                rows={9}
                className="font-mono text-mono-md"
                value={part.source}
                onChange={(event) => {
                  const source = event.currentTarget.value;
                  props.onChange({ ...part, source });
                  setCorrection(firstChord(source));
                }}
              />
            </Field>
          ) : (
            <ReviewPane label={t('preview')}>
              <Chart source={part.source} from={part.key} />
            </ReviewPane>
          )}
        </section>
      </div>
      {props.original.conversion &&
        chord &&
        (props.confirmed === chord ? (
          <Alert variant="success">{t('chord_done', { chord })}</Alert>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-md bg-warning-soft p-3">
            <p className="flex-1 basis-48 text-body-sm text-warning">{t('uncertain', { chord })}</p>
            <Label>
              {t('correct')}
              <Input
                className="w-20"
                value={correction}
                onChange={(event) => {
                  setCorrection(event.currentTarget.value);
                }}
              />
            </Label>
            <Button variant="outline" disabled={!correction.trim()} onClick={confirm}>
              <CheckIcon aria-hidden="true" />
              {t('confirm_chord')}
            </Button>
          </div>
        ))}
    </div>
  );
}

function matchName(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/[^\p{L}\p{N}]+/gu, '');
}

function findDuplicate(songs: Song[], title: string) {
  const name = matchName(title);
  return (
    name &&
    songs.find((song) => {
      if (song.archived) {
        return false;
      }
      const firstLines = song.arrangements.map((item) => plainLyrics(item.source).split('\n')[0]);
      return [song.title, song.aliases, song.firstLine, ...firstLines].some(
        (value) => value && matchName(value) === name,
      );
    })
  );
}

export function ImportReview(props: {
  songs: Song[];
  library: string;
  source: ImportSource;
  onSave: (song: Song) => void;
  onBack: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('SongsImport');
  const language = useLocale();
  const [draft, setDraft] = useState(() =>
    readChart({ source: props.source, language, name: t('imported') }),
  );
  const { arrangement: part, song } = draft;
  function setSong(value: Song) {
    setDraft({ ...draft, song: value });
  }
  function setPart(value: Arrangement) {
    setDraft({ ...draft, arrangement: value });
  }
  const [choice, setChoice] = useState('');
  const [confirmed, setConfirmed] = useState('');
  const duplicate = findDuplicate(props.songs, song.title);
  const chord = firstChord(part.source);
  const pending = Boolean(props.source.conversion && chord && confirmed !== chord);
  const reference = !props.source.text;
  const append = duplicate && choice === 'append';
  const skip = choice === 'skip';

  function save() {
    if (skip) {
      props.onCancel();
      return;
    }
    if (append) {
      props.onSave({
        ...duplicate,
        files: [...duplicate.files, ...song.files],
        arrangements: [...duplicate.arrangements, part],
      });
      return;
    }
    props.onSave({ ...song, arrangements: [part] });
  }

  return (
    <form
      className="grid grid-cols-1 gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <header className="grid gap-1">
        <h1 className="text-heading-1 text-heading">{t('review_title')}</h1>
        <p className="text-body-sm text-subtle-foreground">
          {[props.library, props.source.file?.name].filter(Boolean).join(' · ')}
        </p>
      </header>
      {reference ? (
        <Alert>{t('reference')}</Alert>
      ) : (
        <Compare
          original={props.source}
          arrangement={part}
          onChange={setPart}
          confirmed={confirmed}
          onConfirm={setConfirmed}
        />
      )}
      {duplicate && (
        <div className="grid gap-1">
          <Alert variant="warning">
            <AlertTitle>{t('duplicate', { title: duplicate.title })}</AlertTitle>
            {t('keep_original', {
              artist: duplicate.artist,
              keys: duplicate.arrangements.map((item) => item.key).join(' · '),
            })}
          </Alert>
          <RadioGroup
            orientation="horizontal"
            aria-label={t('save_as')}
            value={choice}
            onValueChange={setChoice}
          >
            {['new_song', 'append', 'skip'].map((value) => (
              <Label key={value}>
                <RadioGroupItem value={value} />
                {t(value)}
              </Label>
            ))}
          </RadioGroup>
        </div>
      )}
      {!skip && (
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <SongFields
              song={song}
              fields={['title']}
              onChange={(value) => {
                setSong(value);
                setChoice('');
              }}
            />
            <Field label={t('arrangement')}>
              <Input
                value={part.name}
                required
                onChange={(event) => {
                  setPart({ ...part, name: event.currentTarget.value });
                }}
              />
            </Field>
            {!append && (
              <>
                <SongFields song={song} fields={['artist', 'writers', 'url']} onChange={setSong} />
                <UsageRights song={song} onChange={setSong} />
              </>
            )}
          </div>
          {!reference && (
            <div className="grid grid-cols-3 gap-3">
              <Field label={t('key')}>
                <NativeSelect
                  value={part.key}
                  onChange={(event) => {
                    setPart({ ...part, key: event.currentTarget.value });
                  }}
                >
                  {keys.map((key) => (
                    <option key={key}>{key}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t('tempo')}>
                <Input
                  type="number"
                  min={30}
                  max={300}
                  required
                  value={part.tempo || ''}
                  onChange={(event) => {
                    setPart({ ...part, tempo: Number(event.currentTarget.value) });
                  }}
                />
              </Field>
              <Field label={t('capo')}>
                <Input
                  type="number"
                  min={0}
                  max={12}
                  value={part.capo}
                  onChange={(event) => {
                    setPart({ ...part, capo: Number(event.currentTarget.value) });
                  }}
                />
              </Field>
            </div>
          )}
        </div>
      )}
      <footer className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
        <Button variant="ghost" onClick={props.onBack}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('back')}
        </Button>
        <Button
          type="submit"
          disabled={
            Boolean(duplicate && !choice) ||
            (!skip && (!song.title.trim() || pending || (!reference && !part.source.trim())))
          }
        >
          {skip ? t('skip') : t('save_import')}
        </Button>
      </footer>
    </form>
  );
}
