import { parseKey } from '@sundae/app-songs/contracts';
import { KeySelect } from '@sundae/app-songs/ui/web';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { UnlinkIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslations } from 'use-intl';
import type { LeaderChoice, MusicActions, OrderItem, PlanTime, Volunteer } from '../../contracts';
import { placements, includesService, kinds, withoutChartDetails, sections } from '../../Order';
import { positionGroup } from '../../Volunteers';
import { SongArrangement, LibrarySong } from './LibrarySong';
import { KeyRecall, MemberSelect, ResourceFields } from './MusicFields';
import type { ItemDraft, Proposal } from './OrderDraft';

function ServiceChoices(props: {
  services: PlanTime[];
  item: OrderItem;
  invalid?: boolean;
  onChange: (ids: string[] | null) => void;
}) {
  const t = useTranslations('Planner');
  const { item, services } = props;
  const error = useId();
  const ids = services.map((service) => service.id);
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-x-4">
      <legend className="text-label">{t('include_at')}</legend>
      <Label className="w-full cursor-pointer text-body-sm">
        <Checkbox
          checked={item.serviceIds === null}
          aria-invalid={props.invalid}
          aria-describedby={props.invalid ? error : undefined}
          onCheckedChange={(checked) => {
            props.onChange(checked ? null : ids);
          }}
        />
        {t('all_future')}
      </Label>
      {services.map((service) => (
        <Label key={service.id} className="min-w-0 cursor-pointer gap-2 text-body-sm">
          <Checkbox
            checked={includesService(item, service.id)}
            onCheckedChange={(checked) => {
              const selected = ids.filter((id) => id !== service.id && includesService(item, id));
              if (checked) {
                selected.push(service.id);
              }
              props.onChange(selected);
            }}
          />
          {service.time}
          {service.label && ` · ${service.label}`}
        </Label>
      ))}
      {props.invalid && (
        <span id={error} role="alert" className="w-full text-caption text-destructive">
          {t('select_service')}
        </span>
      )}
    </fieldset>
  );
}

function LeaderFields(props: {
  stale: boolean;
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
      {(Boolean(leaders.length) || item.positionId) && (
        <Field label={t('linked_leader')}>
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
            {item.positionId && !leaders.some((row) => row.id === item.positionId) && (
              <NativeSelectOption value={item.positionId}>
                {item.leader || t('unnamed')}
              </NativeSelectOption>
            )}
            {leaders.map((choice) => (
              <NativeSelectOption key={choice.id} value={choice.id}>
                {[
                  positionGroup(choice.group),
                  choice.name,
                  choice.seat,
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
      {item.kind === 'song' && !item.positionId && props.members && (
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
      {!props.members && item.memberId && (
        <div className="flex flex-wrap items-center gap-2">
          <span>{item.leader || t('unnamed')}</span>
          <Button
            variant="ghost"
            onClick={() => {
              props.onChange({ ...item, memberId: undefined, leader: '' });
            }}
          >
            {t('manual_leader')}
          </Button>
        </div>
      )}
      {!item.positionId && !item.memberId && (
        <Field label={t('leader')}>
          <Input
            maxLength={160}
            value={item.leader}
            onChange={(event) => {
              props.onChange({ ...item, leader: event.target.value });
            }}
          />
        </Field>
      )}
      <div className="empty:hidden">
        {!props.stale && <KeyRecall item={item} music={props.music} onChange={props.onChange} />}
      </div>
    </>
  );
}

type Fields = {
  draft: ItemDraft;
  stale: boolean;
  members?: Volunteer[];
  leaders?: LeaderChoice[];
  music?: MusicActions;
  songLink?: (arrangementId: string) => string;
  services: PlanTime[];
  proposed: Proposal;
  submitted: boolean;
  onChange: (item: OrderItem) => void;
  onLength: (length: string) => void;
};

function Classification(props: Fields) {
  const t = useTranslations('Planner');
  const { item } = props.draft;
  return (
    <div className="grid min-w-0 gap-3 @xs:grid-cols-2">
      <Field label={t('item_kind')}>
        <NativeSelect
          value={item.kind}
          onChange={(event) => {
            const kind = kinds.find((value) => value === event.target.value);
            if (kind) {
              props.onChange({
                ...withoutChartDetails(item),
                kind,
                placement:
                  item.kind === 'placeholder' && kind === 'song' ? item.placement : undefined,
                key: '',
                revisionId: undefined,
                transition: undefined,
                memberId: undefined,
                leader: item.memberId ? '' : item.leader,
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
              props.onChange({ ...item, section, placement: undefined });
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
  );
}

function PerformanceFields(props: Fields) {
  const t = useTranslations('Planner');
  const { item, length } = props.draft;
  const key = item.revisionId && parseKey(item.key);
  const { leaders = [], proposed } = props;
  return (
    <>
      {item.kind !== 'heading' && (
        <div className="grid min-w-0 items-start gap-3 @xs:grid-cols-[1fr_1.4fr]">
          {item.kind === 'song' &&
            (key ? (
              <Label className="grid min-w-0 gap-1">
                {t('song_key')}
                <KeySelect
                  label={t('song_key')}
                  value={key}
                  onChange={(value) => {
                    props.onChange({ ...item, key: value });
                  }}
                />
              </Label>
            ) : (
              <Field label={t('song_key')}>
                <Input
                  maxLength={20}
                  value={item.key}
                  onChange={(event) => {
                    props.onChange({ ...item, key: event.target.value });
                  }}
                />
              </Field>
            ))}
          <Field
            label={t('duration')}
            error={proposed.invalidDuration ? t('invalid_duration') : undefined}
            className={item.kind === 'song' ? undefined : 'col-span-full'}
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
                props.onLength(event.target.value);
              }}
            />
          </Field>
        </div>
      )}
      {(item.kind !== 'heading' || item.leader || item.positionId) && (
        <LeaderFields {...props} item={item} leaders={leaders} />
      )}
      <ServiceChoices
        services={props.services}
        item={item}
        invalid={proposed.invalidScope}
        onChange={(serviceIds) => {
          const linked = leaders.find((row) => row.id === item.positionId);
          const unlink =
            linked?.serviceId && (serviceIds?.length !== 1 || serviceIds[0] !== linked.serviceId);
          props.onChange({
            ...item,
            serviceIds,
            ...(unlink ? { positionId: undefined, leader: '' } : {}),
          });
        }}
      />
    </>
  );
}

function MoreOptions(props: Fields) {
  const t = useTranslations('Planner');
  const { item } = props.draft;
  const { overlap } = props.proposed;
  return (
    <details className="min-w-0 border-t border-border">
      <summary className="min-h-control cursor-pointer content-center text-label text-primary">
        {t('more_options')}
      </summary>
      <div className="grid min-w-0 gap-3 pt-2">
        {item.section === 'during' && (item.kind === 'song' || item.kind === 'placeholder') && (
          <Field
            label={t('placement')}
            error={
              overlap &&
              t('placement_overlap', {
                placement: t(overlap.placement),
                times: props.services
                  .filter((slot) => overlap.serviceIds.includes(slot.id))
                  .map((slot) => slot.time)
                  .join(', '),
              })
            }
          >
            <NativeSelect
              value={item.placement ?? ''}
              onChange={(event) => {
                const placement = placements.find((value) => value === event.target.value);
                props.onChange({ ...item, placement });
              }}
            >
              <NativeSelectOption value="">{t('no_placement')}</NativeSelectOption>
              {placements.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {t(value)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}
        <p className="text-caption text-subtle-foreground">{t('published_notes')}</p>
        {(['notes', 'music', 'technical'] as const).map((field) => (
          <Field key={field} label={t(field)}>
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

        {item.revisionId && props.music && <ResourceFields item={item} onChange={props.onChange} />}
      </div>
    </details>
  );
}

function canPickSong(draft: ItemDraft) {
  const { kind, revisionId } = draft.item;
  return (
    kind === 'placeholder' ||
    (kind === 'song' && !revisionId) ||
    (draft.adding && kind === 'general')
  );
}

export function ItemFields(props: Fields) {
  const t = useTranslations('Planner');
  const { item } = props.draft;
  const optional = item.kind === 'placeholder';
  const label = item.kind === 'reading' ? 'reference' : 'item_title';
  const performance = <PerformanceFields {...props} />;
  return (
    <>
      {props.draft.adding && <Classification {...props} />}
      {!item.revisionId && (
        <Field
          label={t(optional ? 'title' : label)}
          error={props.submitted && props.proposed.invalidTitle ? t('required_title') : undefined}
        >
          <Input
            required={!optional}
            maxLength={300}
            value={item.title}
            onChange={(event) => {
              props.onChange({ ...item, title: event.target.value });
            }}
          />
        </Field>
      )}
      {props.music && canPickSong(props.draft) && (
        <div className="flex flex-wrap gap-2">
          <LibrarySong music={props.music} item={item} onChange={props.onChange} />
        </div>
      )}
      {props.music && item.revisionId ? (
        <SongArrangement {...props} item={item} music={props.music} revisionId={item.revisionId}>
          {performance}
        </SongArrangement>
      ) : (
        performance
      )}
      {item.kind !== 'heading' && (
        <>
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
        </>
      )}
      {!props.draft.adding && <Classification {...props} />}
      {item.revisionId && (
        <div className="flex flex-wrap gap-2">
          {props.music && <LibrarySong music={props.music} item={item} onChange={props.onChange} />}
          <Button
            variant="ghost"
            onClick={() => {
              props.onChange({ ...withoutChartDetails(item), revisionId: undefined });
            }}
          >
            <UnlinkIcon aria-hidden="true" />
            {t('make_manual')}
          </Button>
        </div>
      )}
      <MoreOptions {...props} />
    </>
  );
}
