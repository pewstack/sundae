import { Button } from '@sundae/design-system/components/button';
import { Card, CardTitle } from '@sundae/design-system/components/card';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { RadioGroup, RadioGroupItem } from '@sundae/design-system/components/radio-group';
import { SearchField } from '@sundae/design-system/components/search-field';
import { Slider } from '@sundae/design-system/components/slider';
import { Status } from '@sundae/design-system/components/status';
import { Switch } from '@sundae/design-system/components/switch';
import { Textarea } from '@sundae/design-system/components/textarea';
import { SaveIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

export function DirectorySearch() {
  const t = useTranslations('Stories');
  const [query, setQuery] = useState('');
  return <SearchField label={t('search')} value={query} onChange={setQuery} />;
}

export function VenueField(props: React.ComponentProps<typeof NativeSelect>) {
  const t = useTranslations('Stories');
  return (
    <Field label={t('venue')}>
      <NativeSelect name="venue" {...props}>
        <NativeSelectOption value="hall">{t('hall')}</NativeSelectOption>
        <NativeSelectOption value="chapel">{t('chapel')}</NativeSelectOption>
      </NativeSelect>
    </Field>
  );
}

export function NotesField(props: React.ComponentProps<typeof Textarea>) {
  const t = useTranslations('Stories');
  return (
    <Field label={t('notes')}>
      <Textarea name="notes" placeholder={t('notes_hint')} {...props} />
    </Field>
  );
}

export function ServiceForm() {
  const t = useTranslations('Stories');
  const [state, setState] = useState<'idle' | 'invalid' | 'saved'>('idle');

  return (
    <Card>
      <CardTitle>{t('fields')}</CardTitle>
      <form
        className="grid gap-5"
        onChange={() => {
          if (state === 'saved') {
            setState('idle');
          }
        }}
        onReset={() => {
          setState('idle');
        }}
        onSubmit={(event) => {
          event.preventDefault();
          setState('saved');
        }}
      >
        <Field
          label={t('title')}
          description={t('title_hint')}
          error={state === 'invalid' ? t('title_error') : undefined}
        >
          <Input
            name="title"
            defaultValue={t('service')}
            required
            pattern=".*\S.*"
            onChange={(event) => {
              if (event.currentTarget.validity.valid) {
                setState('idle');
              }
            }}
            onInvalid={(event) => {
              event.preventDefault();
              setState('invalid');
              event.currentTarget.focus();
            }}
          />
        </Field>
        <VenueField />
        <NotesField />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit">
            <SaveIcon aria-hidden="true" />
            {t('save')}
          </Button>
          <Button type="reset" variant="outline">
            {t('reset')}
          </Button>
          {state === 'saved' && (
            <output>
              <Status variant="success">{t('saved')}</Status>
            </output>
          )}
        </div>
      </form>
    </Card>
  );
}

export function Reminder(props: React.ComponentProps<typeof Checkbox>) {
  const t = useTranslations('Stories');
  return (
    <Label>
      <Checkbox defaultChecked {...props} />
      {t('reminder')}
    </Label>
  );
}

export function Publication(props: React.ComponentProps<typeof Switch>) {
  const t = useTranslations('Stories');
  return (
    <Label>
      <Switch {...props} />
      {t('public')}
    </Label>
  );
}

export function AudienceChoice(props: { disabled?: boolean }) {
  const t = useTranslations('Stories');
  const audienceId = useId();
  return (
    <div>
      <span className="text-label" id={audienceId}>
        {t('audience')}
      </span>
      <RadioGroup
        orientation="horizontal"
        defaultValue="team"
        aria-labelledby={audienceId}
        disabled={props.disabled}
      >
        <Label>
          <RadioGroupItem value="team" />
          {t('team')}
        </Label>
        <Label>
          <RadioGroupItem value="all" />
          {t('everyone')}
        </Label>
      </RadioGroup>
    </div>
  );
}

export function VolumeControl(props: { disabled?: boolean }) {
  const t = useTranslations('Stories');
  const [volume, setVolume] = useState(60);

  return (
    <div>
      <div className="flex justify-between text-label">
        {t('volume')}
        <span data-numeric>{t('percent', { value: volume })}</span>
      </div>
      <Slider
        aria-label={t('volume')}
        disabled={props.disabled}
        value={[volume]}
        onValueChange={([value = 0]) => {
          setVolume(value);
        }}
      />
    </div>
  );
}

export function SelectionControls() {
  const t = useTranslations('Stories');
  return (
    <Card>
      <CardTitle>{t('choices')}</CardTitle>
      <div className="grid">
        <Reminder />
        <Publication />
      </div>
      <AudienceChoice />
      <VolumeControl />
    </Card>
  );
}
