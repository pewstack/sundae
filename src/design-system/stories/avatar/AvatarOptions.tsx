import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { cn } from '@sundae/design-system/lib/utils';
import { BanIcon, CheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import type { AvatarDesign } from './artwork';
import { avatarOptions, avatarSwatches, renderAvatar } from './artwork';

const panels = [
  { id: 'face', fields: ['skin', 'shape', 'detail'] },
  { id: 'hair', fields: ['hair', 'hairColor', 'beard'] },
  { id: 'features', fields: ['eyes', 'brows', 'mouth'] },
  { id: 'clothes', fields: ['outfit', 'fabric', 'background'] },
  {
    id: 'extras',
    fields: ['glasses', 'glassesColor', 'earrings', 'earringColor'],
  },
] as const;

type Field = keyof AvatarDesign;
type EditorProps = {
  design: AvatarDesign;
  onChange: (design: AvatarDesign) => void;
};

export function Portrait(props: {
  design: AvatarDesign;
  feature?: Field;
  alt: string;
  className: string;
}) {
  const svg = renderAvatar(props.design, props.feature);
  return (
    // oxlint-disable-next-line next/no-img-element -- Storybook renders a local SVG data URL.
    <img
      loading="eager"
      width={320}
      height={320}
      className={props.className}
      alt={props.alt}
      src={`data:image/svg+xml,${encodeURIComponent(svg)}`}
    />
  );
}

function Option(props: { design: AvatarDesign; field: Field }) {
  const swatches: Partial<Record<Field, string>> = avatarSwatches(props.design);
  const color = swatches[props.field];
  if (color) {
    return (
      <span className="grid size-11 place-items-center rounded-full peer-checked:ring-2 peer-checked:ring-primary">
        <span
          className="size-9 rounded-full border border-ink/10"
          style={{ backgroundColor: color }}
        />
      </span>
    );
  }
  return (
    <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-field group-hover:border-primary peer-checked:border-primary peer-checked:bg-accent peer-checked:ring-1 peer-checked:ring-primary">
      {props.design[props.field] === 'none' ? (
        <BanIcon aria-hidden="true" className="size-5 text-muted-foreground" />
      ) : (
        <Portrait
          design={props.design}
          feature={props.field}
          alt=""
          className={cn(
            'size-full min-h-0 object-contain',
            (props.field === 'eyes' || props.field === 'mouth' || props.field === 'brows') &&
              'max-w-18',
          )}
        />
      )}
    </span>
  );
}

function Choices(props: EditorProps & { field: Field }) {
  const t = useTranslations('AvatarEditor');
  const id = useId();
  const { field } = props;
  const swatch = Object.hasOwn(avatarSwatches(props.design), field);
  const choices = avatarOptions[field];
  if (
    (field === 'glassesColor' && props.design.glasses === 'none') ||
    (field === 'earringColor' && props.design.earrings === 'none') ||
    (field === 'hairColor' && props.design.hair === 'bald' && props.design.beard === 'none')
  ) {
    return null;
  }
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 flex w-full flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-heading-4">{t(`fields.${field}`)}</span>
        <span aria-hidden="true" className="text-caption text-subtle-foreground">
          {t(`options.${props.design[field]}`)}
        </span>
      </legend>
      <div
        className={cn(
          'grid gap-2 sm:gap-3',
          (choices.length === 4 || choices.length === 8) && 'grid-cols-4',
          choices.length === 5 && 'grid-cols-5',
          choices.length === 6 && 'grid-cols-3 min-[360px]:grid-cols-6',
          choices.length === 12 && 'grid-cols-4 min-[360px]:grid-cols-6',
          swatch &&
            'grid-cols-4 justify-items-center gap-1 min-[384px]:grid-cols-8 min-[384px]:gap-0 sm:gap-1',
        )}
      >
        {choices.map((choice) => (
          <label
            key={choice}
            className={cn(
              'group relative flex cursor-pointer justify-center rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
              swatch && 'rounded-full',
              !swatch && 'h-16 sm:h-18',
            )}
            title={t(`options.${choice}`)}
          >
            <input
              type="radio"
              className="peer absolute inset-0 z-1 size-full cursor-pointer opacity-0 max-md:scroll-mt-[calc(22dvh+2rem)] max-md:scroll-mb-24"
              name={id}
              value={choice}
              aria-label={t(`options.${choice}`)}
              checked={choice === props.design[field]}
              onChange={() => {
                props.onChange({ ...props.design, [field]: choice });
              }}
            />
            <Option design={{ ...props.design, [field]: choice }} field={field} />
            <CheckIcon
              aria-hidden="true"
              strokeWidth={3}
              className={cn(
                'absolute -top-1 -right-1 hidden size-4 rounded-full bg-primary p-0.5 text-primary-foreground peer-checked:block',
                swatch && 'top-auto right-0 bottom-0',
              )}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AvatarOptions(props: EditorProps) {
  const t = useTranslations('AvatarEditor');
  return (
    <Tabs defaultValue="face" className="min-w-0">
      <TabsList aria-label={t('customize')} className="w-full justify-between gap-x-1 sm:gap-x-2">
        {panels.map(({ id }) => (
          <TabsTrigger key={id} value={id} className="min-w-11 rounded-sm">
            {t(`tabs.${id}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      {panels.map(({ id, fields }) => (
        <TabsContent key={id} value={id} className="grid content-start gap-5">
          {fields.map((field) => (
            <Choices key={field} field={field} {...props} />
          ))}
        </TabsContent>
      ))}
    </Tabs>
  );
}
