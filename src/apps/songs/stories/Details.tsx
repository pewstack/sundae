import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@sundae/ui-web/components/accordion';
import { Alert } from '@sundae/ui-web/components/alert';
import { Avatar, AvatarImage } from '@sundae/ui-web/components/avatar';
import { Badge } from '@sundae/ui-web/components/badge';
import { Button } from '@sundae/ui-web/components/button';
import { Checkbox } from '@sundae/ui-web/components/checkbox';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { Label } from '@sundae/ui-web/components/label';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/ui-web/components/tabs';
import {
  FileAudioIcon,
  FileIcon,
  FileImageIcon,
  FileTextIcon,
  FilmIcon,
  LinkIcon,
  LockKeyholeIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { keys, plainLyrics } from './Model';
import type { Arrangement, Attachment, Song } from './Model';

type TextField =
  | 'title'
  | 'artist'
  | 'aliases'
  | 'firstLine'
  | 'writers'
  | 'catalog'
  | 'publisher'
  | 'translator'
  | 'notice'
  | 'url';

export function SongFields(props: {
  song: Song;
  fields: TextField[];
  onChange: (song: Song) => void;
}) {
  const t = useTranslations('SongsImport');
  return props.fields.map((field) => (
    <Field key={field} label={t(field)}>
      <Input
        value={props.song[field] ?? ''}
        onChange={(event) => {
          props.onChange({ ...props.song, [field]: event.currentTarget.value });
        }}
      />
    </Field>
  ));
}

const rights = ['original', 'public', 'licensed', 'unverified'] as const;

export function UsageRights(props: { song: Song; onChange: (song: Song) => void }) {
  const t = useTranslations('SongsImport');
  return (
    <Field label={t('rights')}>
      <NativeSelect
        value={props.song.rights}
        onChange={(event) => {
          const value = rights.find((right) => right === event.currentTarget.value);
          if (value) {
            props.onChange({ ...props.song, rights: value });
          }
        }}
      >
        {rights.map((right) => (
          <option key={right} value={right}>
            {t(right)}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}

const fileIcons = {
  audio: FileAudioIcon,
  video: FilmIcon,
  photo: FileImageIcon,
  pdf: FileTextIcon,
  document: FileIcon,
  link: LinkIcon,
};

export function fileKind(file: File): Attachment['kind'] {
  if (file.type.startsWith('audio/')) {
    return 'audio';
  }
  if (file.type.startsWith('video/')) {
    return 'video';
  }
  if (file.type.startsWith('image/')) {
    return 'photo';
  }
  return file.type === 'application/pdf' ? 'pdf' : 'document';
}

function Files(props: { song: Song; arrangement: Arrangement; onChange: (song: Song) => void }) {
  const t = useTranslations('SongsImport');
  const [active, setActive] = useState('');
  const [url, setUrl] = useState('');
  const { files } = props.song;

  function add(data: Pick<Attachment, 'name' | 'kind' | 'url'>) {
    const id = crypto.randomUUID();
    props.onChange({
      ...props.song,
      files: [...files, { ...data, id, private: true, arrangementId: props.arrangement.id }],
    });
    setActive(id);
  }

  function update(file: Attachment) {
    props.onChange({
      ...props.song,
      files: files.map((item) => (item.id === file.id ? file : item)),
    });
  }

  return (
    <div className="grid gap-5">
      <h2 className="sr-only">{t('files')}</h2>
      <Accordion type="single" collapsible value={active} onValueChange={setActive}>
        {files.map((file) => {
          const Icon = fileIcons[file.kind];
          const target = props.song.arrangements.find((item) => item.id === file.arrangementId);
          const mismatch = file.key && file.key !== (target ?? props.arrangement).key;
          return (
            <AccordionItem key={file.id} value={file.id}>
              <AccordionTrigger>
                <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span>{file.name}</span>
                  <span className="text-caption font-normal text-subtle-foreground">
                    {[
                      t(file.kind),
                      target?.name ?? t('all_arrangements'),
                      file.key,
                      file.required && t('required'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {mismatch && (
                    <Badge variant="warning">
                      {t('mismatch', { key: (target ?? props.arrangement).key })}
                    </Badge>
                  )}
                </span>
                {file.private && (
                  <Badge variant="secondary">
                    <LockKeyholeIcon aria-hidden="true" />
                    {t('private')}
                  </Badge>
                )}
              </AccordionTrigger>
              <AccordionContent>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('attachment_scope')}>
                    <NativeSelect
                      value={file.arrangementId ?? ''}
                      onChange={(event) => {
                        update({ ...file, arrangementId: event.currentTarget.value || undefined });
                      }}
                    >
                      <option value="">{t('all_arrangements')}</option>
                      {props.song.arrangements.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label={t('file_key')}>
                    <NativeSelect
                      value={file.key ?? ''}
                      onChange={(event) => {
                        update({ ...file, key: event.currentTarget.value || undefined });
                      }}
                    >
                      <option value="">{t('no_key')}</option>
                      {keys.map((key) => (
                        <option key={key}>{key}</option>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4">
                  {(['private', 'required', 'restricted'] as const).map((flag) => (
                    <Label key={flag}>
                      <Checkbox
                        checked={Boolean(file[flag])}
                        onCheckedChange={(checked) => {
                          update({ ...file, [flag]: checked === true });
                        }}
                      />
                      {t(flag)}
                    </Label>
                  ))}
                  <Button
                    variant="destructive-ghost"
                    onClick={() => {
                      props.onChange({
                        ...props.song,
                        files: files.filter((item) => item.id !== file.id),
                      });
                    }}
                  >
                    <Trash2Icon aria-hidden="true" />
                    {t('remove')}
                  </Button>
                </div>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
      <Field label={t('attach_file')} description={t('file_hint')}>
        <Input
          type="file"
          accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.txt,.cho,.chopro"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) {
              add({ name: file.name, kind: fileKind(file) });
            }
            event.currentTarget.value = '';
          }}
        />
      </Field>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          add({ kind: 'link', url, name: url });
          setUrl('');
        }}
      >
        <Field label={t('streaming_link')} className="grow">
          <Input
            type="url"
            pattern="https?://.+"
            required
            value={url}
            onChange={(event) => {
              setUrl(event.currentTarget.value);
            }}
          />
        </Field>
        <Button type="submit" variant="outline">
          <PlusIcon aria-hidden="true" />
          {t('add_link')}
        </Button>
      </form>
    </div>
  );
}

function splitList(value: string) {
  return [
    ...new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

export function Details(props: {
  song: Song;
  arrangement: Arrangement;
  library: string;
  onSave: (song: Song) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('SongsImport');
  const [song, setSong] = useState<Song>(() => ({
    ...props.song,
    firstLine: props.song.firstLine ?? plainLyrics(props.arrangement.source).split('\n')[0],
  }));
  const [tags, setTags] = useState(song.tags.join(', '));
  const [collections, setCollections] = useState(song.collections.join(', '));
  return (
    <div className="grid grid-cols-1 gap-5">
      <header className="flex items-center gap-3">
        <Avatar className="size-14 rounded-sm">
          <AvatarImage alt="" src={song.art} />
        </Avatar>
        <div>
          <h1 className="text-heading-2 text-heading">{t('details')}</h1>
          <p className="text-body-sm text-subtle-foreground">
            {props.library} · {props.song.title}
          </p>
        </div>
      </header>
      <Tabs defaultValue="song">
        <TabsList aria-label={t('details')}>
          <TabsTrigger value="song">{t('song')}</TabsTrigger>
          <TabsTrigger value="credits">{t('credits')}</TabsTrigger>
          <TabsTrigger value="files">
            {t('files')} <Badge variant="secondary">{song.files.length}</Badge>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="song">
          <div className="grid gap-4 sm:grid-cols-2">
            <SongFields
              song={song}
              fields={['title', 'artist', 'aliases', 'firstLine']}
              onChange={setSong}
            />
            <Field label={t('language')}>
              <NativeSelect
                value={song.language}
                onChange={(event) => {
                  setSong({ ...song, language: event.currentTarget.value });
                }}
              >
                <option value="en">{t('english')}</option>
                <option value="fr">{t('french')}</option>
              </NativeSelect>
            </Field>
            <SongFields song={song} fields={['catalog']} onChange={setSong} />
            <Field label={t('tags')} description={t('comma_hint')}>
              <Input
                value={tags}
                onChange={(event) => {
                  setTags(event.currentTarget.value);
                }}
              />
            </Field>
            <Field label={t('collections')} description={t('comma_hint')}>
              <Input
                value={collections}
                onChange={(event) => {
                  setCollections(event.currentTarget.value);
                }}
              />
            </Field>
          </div>
        </TabsContent>
        <TabsContent value="credits">
          <div className="grid gap-4 sm:grid-cols-2">
            <SongFields
              song={song}
              fields={['writers', 'publisher', 'translator', 'notice', 'url']}
              onChange={setSong}
            />
            <UsageRights song={song} onChange={setSong} />
            {song.rights === 'unverified' && (
              <Alert className="sm:col-span-2" variant="warning">
                {t('verify_rights')}
              </Alert>
            )}
          </div>
        </TabsContent>
        <TabsContent value="files">
          <Files song={song} arrangement={props.arrangement} onChange={setSong} />
        </TabsContent>
      </Tabs>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button variant="ghost" onClick={props.onCancel}>
          {t('cancel')}
        </Button>
        <Button
          disabled={!song.title.trim()}
          onClick={() => {
            props.onSave({ ...song, tags: splitList(tags), collections: splitList(collections) });
          }}
        >
          {t('save_details')}
        </Button>
      </footer>
    </div>
  );
}
