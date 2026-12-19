import { Button } from '@sundae/ui-web/components/button';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { Textarea } from '@sundae/ui-web/components/textarea';
import { ChevronLeftIcon, ChevronRightIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { changeLyrics, readLyrics, writeLyrics } from './EditorScore';
import { transposeChord } from './Model';

export function EditorLyrics(props: {
  body: string;
  songKey: string;
  onChange: (body: string) => void;
}) {
  const t = useTranslations('SongsEditor');
  const [caret, setCaret] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const lyrics = readLyrics(props.body);
  const { text, anchors } = lyrics;
  const position = Math.min(caret, text.length);
  const selected = anchors.find((anchor) => anchor.at === position);
  const syllable = text.slice(position).match(/^\S+/u)?.[0];
  const suggestions = ['C', 'Dm', 'Em', 'F', 'G', 'Am'].map((symbol) =>
    transposeChord(symbol, 'C', props.songKey),
  );

  function place(symbol: string, at = position) {
    const next = anchors.filter((anchor) => anchor !== selected);
    if (symbol) {
      next.push({ at, symbol });
      setRecent([symbol, ...recent.filter((chord) => chord !== symbol)].slice(0, 3));
    }
    const addBeat = symbol && at === text.length && !selected;
    props.onChange(writeLyrics({ ...lyrics, text: addBeat ? `${text} ` : text, anchors: next }));
    setCaret(addBeat ? at + 1 : at);
    setCustom('');
  }

  return (
    <div className="grid min-w-0 gap-4">
      {(text || anchors.length > 0) && (
        <p className="rounded-md bg-muted px-3 py-2 text-chart-lyric whitespace-pre-wrap">
          {text.slice(0, anchors[0]?.at)}
          {anchors.map((anchor, index) => {
            const words = text.slice(anchor.at, anchors[index + 1]?.at);
            const first = words.match(/^\S*/u)?.[0] ?? '';
            return (
              <span key={`${anchor.symbol}-${anchor.at}-${words}`}>
                <button
                  type="button"
                  title={t('select_chord', { chord: anchor.symbol, word: first || t('beat') })}
                  aria-pressed={selected === anchor}
                  onClick={() => {
                    setCaret(anchor.at);
                  }}
                  className="inline-grid min-h-11 max-w-full cursor-pointer rounded-xs text-start align-bottom hover:text-primary aria-pressed:underline aria-pressed:decoration-primary aria-pressed:underline-offset-4 pointer-coarse:min-w-11"
                >
                  <span className="text-chart-chord text-primary">{anchor.symbol}</span>
                  <span>{first || '\u00A0'}</span>
                </button>
                {words.slice(first.length)}
              </span>
            );
          })}
        </p>
      )}
      <Field label={t('lyrics')} description={t('lyrics_tip')}>
        <Textarea
          className="field-sizing-content max-h-72"
          rows={4}
          value={text}
          placeholder={t('lyric_hint')}
          onSelect={(event) => {
            setCaret(event.currentTarget.selectionStart);
          }}
          onChange={(event) => {
            setCaret(event.currentTarget.selectionStart);
            props.onChange(changeLyrics(lyrics, event.currentTarget.value));
          }}
        />
      </Field>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (custom.trim()) {
            place(custom.trim());
          }
        }}
      >
        <Field
          className="flex-1 basis-32"
          label={syllable ? t('chord_at', { word: syllable }) : t('chord')}
        >
          <Input
            value={custom}
            placeholder={selected?.symbol ?? 'Em7'}
            onChange={(event) => {
              setCustom(event.currentTarget.value);
            }}
          />
        </Field>
        <Button type="submit" className="min-h-11" variant="outline" disabled={!custom.trim()}>
          {selected ? t('replace') : t('place')}
        </Button>
        {selected && (
          <div className="flex">
            {([-1, 1] as const).map((offset) => {
              const at = position + offset;
              const Icon = offset < 0 ? ChevronLeftIcon : ChevronRightIcon;
              return (
                <Button
                  key={offset}
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={offset < 0 ? t('left') : t('right')}
                  disabled={
                    at < 0 || at > text.length || anchors.some((anchor) => anchor.at === at)
                  }
                  onClick={() => {
                    place(selected.symbol, at);
                  }}
                >
                  <Icon aria-hidden="true" />
                </Button>
              );
            })}
            <Button
              className="size-11"
              variant="destructive-ghost"
              size="icon"
              aria-label={t('remove_chord')}
              onClick={() => {
                place('');
              }}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          </div>
        )}
      </form>
      {[
        { label: t('in_key', { key: props.songKey }), options: suggestions },
        { label: t('recent'), options: recent },
      ].map(
        ({ label, options }) =>
          options.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5" key={label}>
              <span className="me-1 text-label text-subtle-foreground max-sm:basis-full">
                {label}
              </span>
              {options.map((symbol) => (
                <Button
                  key={symbol}
                  variant="secondary"
                  className="min-h-11 min-w-11 px-2 text-primary"
                  onClick={() => {
                    place(symbol);
                  }}
                >
                  {symbol}
                </Button>
              ))}
            </div>
          ),
      )}
      <Field label={t('cue')}>
        <Input
          placeholder={t('cue_hint')}
          value={lyrics.cue}
          onChange={(event) => {
            props.onChange(writeLyrics({ ...lyrics, cue: event.currentTarget.value }));
          }}
        />
      </Field>
    </div>
  );
}
