import { Alert } from '@sundae/ui-web/components/alert';
import { Button } from '@sundae/ui-web/components/button';
import { Checkbox } from '@sundae/ui-web/components/checkbox';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { Label } from '@sundae/ui-web/components/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/ui-web/components/tabs';
import { Textarea } from '@sundae/ui-web/components/textarea';
import { ArrowRightIcon, ScanLineIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { fileKind } from './Details';
import { ImportReview } from './ImportReview';
import type { Attachment, Song } from './Model';

export type ImportSource = {
  text: string;
  file?: Pick<Attachment, 'name' | 'url' | 'kind'>;
  conversion?: boolean;
};

const sampleUrl = 'https://example.org/songbook';
const methods = ['paste', 'link', 'scan', 'upload'];

function sampleChart(song?: Song) {
  const part = song?.arrangements[0];
  if (!song || !part) {
    return '';
  }
  return [
    `{title: ${song.title}}`,
    `{artist: ${song.artist}}`,
    `{composer: ${song.writers}}`,
    `{key: ${part.key}}`,
    `{tempo: ${part.tempo}}`,
    `{capo: ${part.capo ?? 0}}`,
    part.source,
  ].join('\n');
}

function ChartFile(props: {
  scan: boolean;
  sample: ImportSource;
  onChoose: (source?: ImportSource) => void;
}) {
  const t = useTranslations('SongsImport');

  async function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    props.onChoose();
    if (!file) {
      return;
    }
    if (/\.(?:txt|cho|chopro|chordpro|crd)$/iu.test(file.name)) {
      props.onChoose({ text: await file.text(), file: { kind: 'document', name: file.name } });
      return;
    }
    props.onChoose({ ...props.sample, file: { name: file.name, kind: fileKind(file) } });
  }

  return (
    <div className="grid gap-3">
      <Field
        label={props.scan ? t('take_photo') : t('choose_file')}
        description={props.scan ? t('scan_hint') : t('upload_hint')}
      >
        <Input
          type="file"
          capture={props.scan ? 'environment' : undefined}
          accept={
            props.scan ? 'image/*' : '.cho,.chopro,.chordpro,.crd,.txt,.pdf,.doc,.docx,image/*'
          }
          onChange={choose}
        />
      </Field>
      {props.sample.text && (
        <Button
          variant="outline"
          className="w-fit"
          onClick={() => {
            props.onChoose(props.sample);
          }}
        >
          <ScanLineIcon aria-hidden="true" />
          {t('sample_scan')}
        </Button>
      )}
    </div>
  );
}

function readyToReview(source: ImportSource | undefined, consent: boolean) {
  if (source?.conversion && !consent) {
    return false;
  }
  return Boolean(source?.text.trim()) || Boolean(source?.file?.url);
}

export function ImportChart(props: {
  songs: Song[];
  library: string;
  review?: boolean;
  onSave: (song: Song) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('SongsImport');
  const sample = sampleChart(
    props.songs.find((song) => !song.archived && song.arrangements[0]?.source),
  );
  const scan: ImportSource = {
    text: sample,
    file: { kind: 'photo', name: t('scan_name') },
    conversion: true,
  };
  const [review, setReview] = useState(props.review);
  const [method, setMethod] = useState(props.review ? 'scan' : 'paste');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [upload, setUpload] = useState<ImportSource | undefined>(props.review ? scan : undefined);
  const [consent, setConsent] = useState(false);
  const linkOnly = method === 'link' && url !== sampleUrl;
  let source = upload;
  if (method === 'paste') {
    source = { text };
  }
  if (method === 'link') {
    source = { text: linkOnly ? '' : sample, file: { name: url, url, kind: 'link' } };
  }

  if (review && source) {
    return (
      <ImportReview
        {...props}
        source={source}
        onBack={() => {
          setReview(false);
        }}
      />
    );
  }
  return (
    <form
      className="grid grid-cols-1 gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setReview(true);
      }}
    >
      <header className="grid gap-1">
        <h1 className="text-heading-1 text-heading">{t('import_title')}</h1>
        <p className="text-body-sm text-subtle-foreground">
          {t('destination', { library: props.library })}
        </p>
      </header>
      <Tabs
        value={method}
        onValueChange={(value) => {
          setMethod(value);
          setUpload(undefined);
          setConsent(false);
        }}
      >
        <TabsList aria-label={t('source_method')} className="gap-x-4">
          {methods.map((id) => (
            <TabsTrigger key={id} value={id}>
              {t(id)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="paste">
          <div className="grid gap-2">
            <Field label={t('chart_text')} description={t('paste_hint')}>
              <Textarea
                rows={9}
                value={text}
                onChange={(event) => {
                  setText(event.currentTarget.value);
                }}
                placeholder={t('example')}
                className="font-mono text-mono-md"
              />
            </Field>
            {sample && !text && (
              <Button
                variant="link"
                className="w-fit px-0"
                onClick={() => {
                  setText(sample);
                }}
              >
                {t('sample_text')}
              </Button>
            )}
          </div>
        </TabsContent>
        <TabsContent value="link">
          <div className="grid gap-3">
            <Field label={t('source_link')} description={t('link_hint')}>
              <Input
                type="url"
                pattern="https?://.+"
                value={url}
                onChange={(event) => {
                  setUrl(event.currentTarget.value);
                }}
                required
              />
            </Field>
            {sample && (
              <Button
                variant="link"
                className="w-fit px-0"
                onClick={() => {
                  setUrl(sampleUrl);
                }}
              >
                {t('sample_link')}
              </Button>
            )}
            {linkOnly && url && <Alert>{t('reference')}</Alert>}
          </div>
        </TabsContent>
        {['scan', 'upload'].map((id) => (
          <TabsContent key={id} value={id}>
            <ChartFile
              scan={id === 'scan'}
              sample={scan}
              onChoose={(value) => {
                setUpload(value);
                setConsent(false);
              }}
            />
          </TabsContent>
        ))}
      </Tabs>
      {source?.conversion && (
        <div className="grid gap-2">
          <Alert>{t('conversion', { file: source.file?.name ?? '' })}</Alert>
          <Label>
            <Checkbox
              checked={consent}
              onCheckedChange={(checked) => {
                setConsent(checked === true);
              }}
            />
            {t('consent')}
          </Label>
        </div>
      )}
      <footer className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button variant="ghost" onClick={props.onCancel}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={!readyToReview(source, consent)}>
          {linkOnly && url ? t('save_reference') : t('review')}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </footer>
    </form>
  );
}
