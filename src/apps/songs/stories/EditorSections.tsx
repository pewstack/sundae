import { Badge } from '@sundae/ui-web/components/badge';
import { Button } from '@sundae/ui-web/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@sundae/ui-web/components/dropdown-menu';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@sundae/ui-web/components/popover';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  EllipsisIcon,
  PlusIcon,
  RepeatIcon,
  Trash2Icon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { EditorLyrics } from './EditorLyrics';
import { arrange, readLyrics, readScore, sectionText } from './EditorScore';

export function EditorSections(props: {
  source: string;
  songKey: string;
  onChange: (source: string) => void;
}) {
  const t = useTranslations('SongsEditor');
  const [selected, setSelected] = useState(0);
  const [custom, setCustom] = useState('');
  const { source, order, parts } = readScore(props.source, t('verse', { number: 1 }));
  const index = Math.min(selected, order.length - 1);
  const active = parts.find((part) => part.name === order[index]);
  if (!active) {
    return null;
  }

  const count = order.filter((name) => name === active.name).length;
  const lyrics = readLyrics(active.body).text.trim();
  const similar = parts.find(
    (part) => part !== active && lyrics && readLyrics(part.body).text.trim() === lyrics,
  );
  const names = new Set(parts.map((part) => part.name));

  function move(to: number) {
    const next = [...order];
    const [item] = next.splice(index, 1);
    if (item) {
      next.splice(to, 0, item);
      props.onChange(arrange(source, next));
      setSelected(to);
    }
  }

  function add(name: string, type = 'verse', body = '') {
    const next = [...order];
    const creating = !names.has(name);
    next.splice(index + 1, 0, name);
    props.onChange(
      arrange(creating ? `${source}\n\n${sectionText({ name, type, body })}` : source, next),
    );
    setSelected(index + 1);
    setCustom('');
  }

  function unique(name: string) {
    if (!names.has(name)) {
      return name;
    }
    const stem = name.replace(/ \d+$/u, '');
    let n = 2;
    while (names.has(`${stem} ${n}`)) {
      n += 1;
    }
    return `${stem} ${n}`;
  }

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(8rem,0.4fr)_minmax(0,1fr)] sm:gap-6">
      <div className="min-w-0 sm:border-e sm:border-border sm:pe-4">
        <h2 className="mb-2 text-label text-subtle-foreground">{t('order')}</h2>
        <div className="flex flex-wrap gap-1 sm:grid">
          {order.map((name, i) => (
            <Button
              key={`${name}-${order.slice(0, i).filter((entry) => entry === name).length}`}
              variant="ghost"
              aria-pressed={i === index}
              className="min-h-11 justify-start px-2 text-start aria-pressed:bg-accent aria-pressed:text-accent-foreground"
              onClick={() => {
                setSelected(i);
              }}
            >
              <span className="text-caption" data-numeric>
                {i + 1}
              </span>{' '}
              {name}
            </Button>
          ))}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" className="min-h-11 justify-start px-2 text-primary">
                <PlusIcon aria-hidden="true" />
                {t('section')}
              </Button>
            </PopoverTrigger>
            <PopoverContent aria-label={t('section')}>
              {[
                { name: unique(t('verse', { number: 1 })), type: 'verse' },
                { name: t('chorus'), type: 'chorus' },
                { name: t('bridge'), type: 'bridge' },
                { name: t('instrumental'), type: 'verse' },
              ].map(({ name, type }) => (
                <PopoverClose asChild key={name}>
                  <Button
                    variant="secondary"
                    className="justify-start"
                    onClick={() => {
                      add(name, type);
                    }}
                  >
                    {names.has(name) ? (
                      <RepeatIcon aria-hidden="true" />
                    ) : (
                      <PlusIcon aria-hidden="true" />
                    )}
                    {name}
                  </Button>
                </PopoverClose>
              ))}
              <Field label={t('custom')}>
                <Input
                  value={custom}
                  onChange={(event) => {
                    setCustom(event.currentTarget.value);
                  }}
                />
              </Field>
              <PopoverClose asChild>
                <Button
                  disabled={!custom.trim() || /[,{}]/u.test(custom)}
                  onClick={() => {
                    add(custom.trim());
                  }}
                >
                  {names.has(custom.trim()) ? t('repeat') : t('add')}
                </Button>
              </PopoverClose>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      <section className="grid min-w-0 content-start gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-heading-3 text-heading">{active.name}</h2>
          {count > 1 && <Badge>{t('linked', { count })}</Badge>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                className="ms-auto size-11"
                size="icon"
                variant="ghost"
                aria-label={t('actions')}
              >
                <EllipsisIcon aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                disabled={!index}
                onSelect={() => {
                  move(index - 1);
                }}
              >
                <ArrowUpIcon aria-hidden="true" />
                {t('earlier')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={index === order.length - 1}
                onSelect={() => {
                  move(index + 1);
                }}
              >
                <ArrowDownIcon aria-hidden="true" />
                {t('later')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  add(active.name);
                }}
              >
                <RepeatIcon aria-hidden="true" />
                {t('repeat')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  add(unique(active.name), active.type, active.body);
                }}
              >
                <CopyIcon aria-hidden="true" />
                {t('copy')}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={order.length <= 1}
                onSelect={() => {
                  props.onChange(
                    arrange(
                      count > 1 ? source : source.replace(active.raw, ''),
                      order.toSpliced(index, 1),
                    ),
                  );
                  setSelected(Math.max(0, index - 1));
                }}
              >
                <Trash2Icon aria-hidden="true" />
                {t('remove')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {count > 1 && (
          <div className="text-body-sm text-subtle-foreground">
            {t('shared')}
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                const name = unique(active.name);
                props.onChange(
                  arrange(
                    `${source}\n\n${sectionText({ ...active, name })}`,
                    order.with(index, name),
                  ),
                );
              }}
            >
              {t('vary')}
            </Button>
          </div>
        )}
        {similar && count === 1 && (
          <details className="rounded-md bg-muted p-3 text-body-sm">
            <summary className="cursor-pointer text-label text-primary">
              {t('similar', { name: similar.name })}
            </summary>
            {similar.body !== active.body && (
              <div className="my-2 grid gap-2">
                {[similar, active].map((part) => (
                  <div key={part.name}>
                    <strong>{part.name}</strong>
                    <p className="whitespace-pre-wrap">
                      {part.body.split(/(\[[^\]]+\]|\{[^}]+\})/u).map((token, position) =>
                        position % 2 ? (
                          <mark
                            key={position}
                            className="rounded-xs bg-accent text-accent-foreground"
                          >
                            {token}
                          </mark>
                        ) : (
                          token
                        ),
                      )}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <Button
              variant="outline"
              className="mt-2"
              onClick={() => {
                props.onChange(
                  arrange(source.replace(active.raw, ''), order.with(index, similar.name)),
                );
              }}
            >
              {t('link', { name: similar.name })}
            </Button>
          </details>
        )}
        <EditorLyrics
          key={active.name}
          songKey={props.songKey}
          body={active.body}
          onChange={(body) => {
            props.onChange(source.replace(active.raw, () => sectionText({ ...active, body })));
          }}
        />
      </section>
    </div>
  );
}
