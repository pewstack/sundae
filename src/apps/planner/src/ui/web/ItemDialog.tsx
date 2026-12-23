import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { LeaderChoice, MusicActions, OrderItem, PlanTime, Volunteer } from '../../contracts';
import {
  durationLabel,
  includesService,
  kinds,
  newItem,
  parseDuration,
  safeResource,
  withoutChartDetails,
  sections,
} from '../../Order';
import { positionGroup } from '../../Volunteers';
import { SongFields } from './LibrarySong';
import { KeyRecall, MemberSelect, ResourceFields } from './MusicFields';
import { useNestedPortalKey } from './useNestedPortalKey';

function ServiceChoices(props: {
  services: PlanTime[];
  item: OrderItem;
  onChange: (ids: string[] | null) => void;
}) {
  const t = useTranslations('Planner');
  const { item, services } = props;
  if (services.length < 2 && !item.serviceIds) {
    return null;
  }
  const ids = services.map((service) => service.id);
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-x-4">
      <legend className="text-label">{t('include_at')}</legend>
      {services.map((service) => (
        <Label key={service.id} className="min-w-0 cursor-pointer gap-2 text-body-sm">
          <Checkbox
            checked={includesService(item, service.id)}
            onCheckedChange={(checked) => {
              const selected = (item.serviceIds ?? ids).filter((id) => id !== service.id);
              if (checked) {
                selected.push(service.id);
              }
              props.onChange(selected.length === ids.length ? null : selected);
            }}
          />
          {service.time}
          {service.label && ` · ${service.label}`}
        </Label>
      ))}
      {item.serviceIds && (
        <Button
          variant="link"
          onClick={() => {
            props.onChange(null);
          }}
        >
          {t('all_services')}
        </Button>
      )}
      {item.serviceIds?.length === 0 && (
        <span role="alert" className="w-full text-caption text-destructive">
          {t('select_service')}
        </span>
      )}
    </fieldset>
  );
}

function LeaderAndNotes(props: {
  leaders: LeaderChoice[];
  members?: Volunteer[];
  music?: MusicActions;
  services: PlanTime[];
  item: OrderItem;
  onChange: (item: OrderItem) => void;
}) {
  const t = useTranslations('Planner');
  const { leaders, item } = props;
  return (
    <>
      {Boolean(leaders.length) && (
        <Field label={t('linked_leader')} className="@sm:col-span-2">
          <NativeSelect
            value={item.positionId ?? ''}
            onChange={(event) => {
              const choice = leaders.find((row) => row.id === event.target.value);
              props.onChange({
                ...item,
                memberId: undefined,
                positionId: choice?.id,
                leader: choice?.leader ?? '',
                serviceIds: choice?.serviceId ? [choice.serviceId] : item.serviceIds,
              });
            }}
          >
            <NativeSelectOption value="">{t('manual_leader')}</NativeSelectOption>
            {leaders.map((choice) => (
              <NativeSelectOption key={choice.id} value={choice.id}>
                {[
                  positionGroup(choice.group),
                  choice.name,
                  props.services.find((slot) => slot.id === choice.serviceId)?.time,
                  choice.name === choice.leader ? undefined : choice.leader,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {item.kind === 'song' && !item.positionId && (
        <MemberSelect
          members={props.members}
          memberId={item.memberId}
          leader={item.leader}
          onChange={(person) => {
            props.onChange({
              ...item,
              memberId: person?.userId,
              leader: person?.name ?? '',
            });
          }}
        />
      )}
      <Field label={t('leader')}>
        <Input
          maxLength={160}
          disabled={Boolean(item.positionId ?? item.memberId)}
          value={item.leader}
          onChange={(event) => {
            props.onChange({ ...item, leader: event.target.value });
          }}
        />
      </Field>
      <div className="empty:hidden @sm:col-span-2">
        <KeyRecall item={item} music={props.music} onChange={props.onChange} />
      </div>
      <Field label={t('cue')}>
        <Input
          maxLength={500}
          value={item.cue}
          onChange={(event) => {
            props.onChange({ ...item, cue: event.target.value });
          }}
        />
      </Field>
      {item.kind === 'song' && (
        <Field label={t('transition')}>
          <Input
            maxLength={500}
            value={item.transition ?? ''}
            onChange={(event) => {
              props.onChange({
                ...item,
                transition: event.target.value || undefined,
              });
            }}
          />
        </Field>
      )}
      {(['notes', 'music', 'technical'] as const).map((field) => (
        <Field
          key={field}
          label={t(field)}
          className={field === 'notes' ? '@sm:col-span-2' : undefined}
        >
          <Textarea
            rows={2}
            maxLength={2000}
            value={item[field]}
            onChange={(event) => {
              props.onChange({ ...item, [field]: event.target.value });
            }}
          />
        </Field>
      ))}
    </>
  );
}

function invalidItem(item: OrderItem) {
  return (
    item.serviceIds?.length === 0 ||
    [item.recording, item.resource].some((link) => link && !safeResource(link))
  );
}

export function ItemDialog(props: {
  initial?: OrderItem;
  members?: Volunteer[];
  leaders?: LeaderChoice[];
  music?: MusicActions;
  services: PlanTime[];
  onCancel: () => void;
  onApply: (item: OrderItem) => void;
}) {
  const t = useTranslations('Planner');
  const portalKey = useNestedPortalKey();
  const [item, setItem] = useState(() => props.initial ?? newItem());
  const [length, setLength] = useState(durationLabel(item.duration));
  const leaders = props.leaders ?? [];
  const duration = item.kind === 'heading' ? 0 : parseDuration(length);
  const title = t(props.initial ? 'edit_item' : 'add_item');
  const titleLabel = item.kind === 'reading' ? 'reference' : 'item_title';
  const disabled = duration === null || invalidItem(item);
  const optional = item.kind === 'placeholder';
  function apply(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!disabled) {
      props.onApply({
        ...item,
        title: item.title.trim(),
        duration,
        key: item.kind === 'song' ? item.key.trim() : '',
      });
    }
  }

  return (
    <Dialog key={portalKey} open onOpenChange={props.onCancel}>
      <DialogContent
        data-private=""
        className="sm:max-w-2xl"
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('item_hint')}</DialogDescription>
        </DialogHeader>
        <form className="@container grid min-w-0 gap-3" onSubmit={apply}>
          <div className="grid gap-3 @sm:grid-cols-2">
            <Field label={t('item_kind')}>
              <NativeSelect
                value={item.kind}
                onChange={(event) => {
                  const kind = kinds.find((value) => value === event.target.value);
                  if (kind) {
                    setItem({
                      ...withoutChartDetails(item),
                      kind,
                      revisionId: undefined,
                      transition: undefined,
                      memberId: undefined,
                    });
                  }
                }}
              >
                {kinds.map((kind) => (
                  <NativeSelectOption key={kind} value={kind}>
                    {t(kind)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t('section')}>
              <NativeSelect
                value={item.section}
                onChange={(event) => {
                  const section = sections.find((value) => value === event.target.value);
                  if (section) {
                    setItem({ ...item, section });
                  }
                }}
              >
                {sections.map((section) => (
                  <NativeSelectOption key={section} value={section}>
                    {t(section)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <Field label={t(optional ? 'title' : titleLabel)} className="flex-auto basis-48">
              <Input
                required={!optional}
                pattern={optional ? undefined : '.*\\S.*'}
                maxLength={300}
                readOnly={Boolean(item.revisionId)}
                value={item.title}
                onChange={(event) => {
                  setItem({ ...item, title: event.target.value });
                }}
              />
            </Field>
            {item.kind === 'song' && !item.revisionId && (
              <Field label={t('song_key')} className="w-24">
                <Input
                  maxLength={20}
                  value={item.key}
                  onChange={(event) => {
                    setItem({ ...item, key: event.target.value });
                  }}
                />
              </Field>
            )}
            {item.kind !== 'heading' && (
              <Field
                label={t('duration')}
                error={duration === null ? t('invalid_duration') : undefined}
                className="max-w-full flex-auto basis-36"
              >
                <Input
                  data-numeric
                  required
                  maxLength={6}
                  value={length}
                  onFocus={(event) => {
                    event.target.select();
                  }}
                  onChange={(event) => {
                    setLength(event.target.value);
                  }}
                />
              </Field>
            )}
          </div>
          {(item.kind === 'song' || optional) && (props.music ?? item.revisionId) && (
            <SongFields item={item} music={props.music} onChange={setItem} />
          )}
          <ServiceChoices
            services={props.services}
            item={item}
            onChange={(serviceIds) => {
              const linked = leaders.find((row) => row.id === item.positionId);
              const unlink =
                linked?.serviceId &&
                (serviceIds?.length !== 1 || serviceIds[0] !== linked.serviceId);
              setItem({
                ...item,
                serviceIds,
                ...(unlink ? { positionId: undefined, leader: '' } : {}),
              });
            }}
          />
          <div className="grid gap-3 @sm:grid-cols-2">
            <LeaderAndNotes
              item={item}
              leaders={leaders}
              members={props.members}
              services={props.services}
              music={props.music}
              onChange={setItem}
            />
          </div>
          {item.revisionId && props.music && <ResourceFields item={item} onChange={setItem} />}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('close')}</Button>
            </DialogClose>
            <Button type="submit" disabled={disabled}>
              {t(props.initial ? 'apply_item' : 'add_item')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
