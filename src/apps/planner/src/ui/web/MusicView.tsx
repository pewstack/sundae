import { applyPreference, parseKey } from '@sundae/app-songs/contracts';
import type { PreferenceEdit } from '@sundae/app-songs/contracts';
import {
  PerformanceChart,
  PerformancePart,
  PersonalControls,
  SaveErrorContext,
  Stage,
} from '@sundae/app-songs/ui/web';
import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { MusicIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { MusicActions, OrderItem, PlanMusic, PlanTime } from '../../contracts';
import { slotClock } from '../../Schedule';
import { Resources } from './MusicFields';

type TimedItem = { item: OrderItem; time: string };

function ServiceCue(props: TimedItem & { service: PlanTime; changed?: boolean; charts?: boolean }) {
  const t = useTranslations('Planner');
  const { item } = props;
  return (
    <div className="mb-3 grid gap-1 wrap-anywhere whitespace-pre-wrap">
      {props.changed && <Alert variant="warning">{t('version_changed')}</Alert>}
      <p className="text-label text-primary">
        {props.service.label || t('service')} · {slotClock(props.service)}
        {props.time !== props.service.time && ` · ${props.time}`}
        {item.leader && ` · ${item.leader}`}
      </p>
      {item.cue && <p className="font-semibold">{item.cue}</p>}
      {item.transition && (
        <p className="text-primary">
          {t('transition')} · {item.transition}
        </p>
      )}
      {props.charts && <Resources item={item} />}
      {item.music && <p>{item.music}</p>}
      {item.notes && <p>{item.notes}</p>}
    </div>
  );
}

function useRehearsal(music?: MusicActions) {
  const [data, setData] = useState<PlanMusic | null>();
  const [pending, setPending] = useState<PreferenceEdit[]>([]);
  const [failed, setFailed] = useState(false);
  const load = useEffectEvent(async () => {
    try {
      return await music?.rehearse();
    } catch {
      return null;
    }
  });
  // Only request charts while the music panel is mounted. A new plan version
  // or loss of library access remounts this view and drops the previous charts.
  useEffect(() => {
    let closed = false;
    async function fetchCharts() {
      const result = await load();
      if (!closed) {
        setData(result);
      }
    }
    void fetchCharts();
    return () => {
      closed = true;
    };
  }, []);

  async function save(edit: PreferenceEdit) {
    if (!music) {
      return;
    }
    setPending((current) => [...current, edit]);
    setFailed(false);
    try {
      const preferences = await music.preferences(edit);
      if (preferences === 'changed') {
        // Keep the open performance intact until the musician refreshes.
        setFailed(true);
      } else {
        setData((current) => current && preferences && { ...current, preferences });
      }
    } catch {
      setFailed(true);
    }
    setPending((current) => current.filter((entry) => entry !== edit));
  }
  let preferences: PlanMusic['preferences'] = data?.preferences ?? {
    chords: true,
    large: false,
    capos: {},
  };
  for (const edit of pending) {
    preferences = applyPreference(preferences, edit);
  }
  return { data, preferences, failed, save };
}

export function MusicView(props: {
  service: PlanTime;
  items: TimedItem[];
  music?: MusicActions;
  changed?: boolean;
}) {
  const t = useTranslations('Planner');
  const [selected, setSelected] = useState<string>();
  const { data, preferences, failed, save } = useRehearsal(props.music);
  const charts = new Map(data?.charts.map((song) => [song.revisionId, song]));
  const items = props.items.map((row) => {
    const { item } = row;
    const { id, revisionId } = item;
    const song = revisionId && charts.get(revisionId);
    const key = parseKey(item.key);
    const context = (
      <ServiceCue charts={Boolean(song)} {...row} service={props.service} changed={props.changed} />
    );
    const title = [item.title || t('placeholder'), item.key].filter(Boolean).join(' · ');
    const entry = { id, context, cue: item.cue };
    return song && key ? { ...entry, song, key, sequence: item.sequence } : { ...entry, title };
  });
  const active = items.find((item) => item.id === selected) ?? items[0];
  if (!active) {
    return <p>{t('empty_order')}</p>;
  }
  const loading = props.music && data === undefined;
  const failure = failed ? 'failed' : undefined;
  const error = data === null ? 'unavailable' : failure;
  return (
    <SaveErrorContext value={error}>
      <div className="@container grid min-w-0 gap-3" data-private="">
        <ol className="max-h-[36dvh] divide-y divide-border overflow-y-auto p-1">
          {props.items.map(({ item, time }) => {
            const song = item.revisionId && charts.get(item.revisionId);
            return (
              <li key={item.id}>
                <Button
                  variant="ghost"
                  aria-pressed={active.id === item.id}
                  className="w-full min-w-0 items-start justify-start gap-2 px-2 text-start font-normal aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                  onClick={() => {
                    setSelected(item.id);
                  }}
                >
                  <span className="w-14 shrink-0 text-caption leading-5" data-numeric>
                    {time}
                  </span>
                  <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                    <span className="flex min-w-0 items-start gap-1.5">
                      {item.kind === 'song' && (
                        <MusicIcon aria-hidden="true" className="mt-0.5 text-primary" />
                      )}
                      <span
                        className={
                          item.kind === 'song' ? 'min-w-0 font-semibold text-heading' : undefined
                        }
                      >
                        {item.title || t('placeholder')}
                      </span>
                      {item.key && (
                        <Badge className="ms-auto max-w-[40%] shrink-0">{item.key}</Badge>
                      )}
                    </span>
                    {song && (
                      <span className="text-caption">
                        {t('arrangement_revision', {
                          name: song.arrangement,
                          revision: song.revision,
                        })}
                      </span>
                    )}
                    {item.transition && (
                      <span className="text-caption text-primary">
                        {t('transition')} · {item.transition}
                      </span>
                    )}
                    {item.cue && (
                      <span className="text-body-sm whitespace-pre-wrap text-primary">
                        {item.cue}
                      </span>
                    )}
                  </span>
                </Button>
              </li>
            );
          })}
        </ol>
        {error && (
          <Alert variant="warning">
            {error === 'unavailable' ? t('music_unavailable') : t('failed')}
          </Alert>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-heading-4 text-heading">
            {'song' in active ? active.song.title : active.title}
          </h4>
          {loading ? (
            <output>{t('loading')}</output>
          ) : (
            <Stage
              key={`${props.service.id}.${active.id}`}
              items={items}
              selected={active.id}
              preferences={preferences}
              onPreferences={save}
              inCollection
              navigation={{
                previous: t('previous_item'),
                next: t('next_item'),
                position: (current, total) => t('item_position', { current, total }),
              }}
              onSelect={setSelected}
            />
          )}
        </div>
        {active.context}
        {'song' in active && (
          <>
            <PersonalControls id={active.id} preferences={preferences} onPreferences={save} />
            <PerformancePart performanceKey={active.key} capo={preferences.capos[active.id] ?? 0} />
            <PerformanceChart
              sequence={active.sequence}
              song={active.song}
              performanceKey={active.key}
              capo={preferences.capos[active.id]}
              chords={preferences.chords}
              large={preferences.large}
            />
          </>
        )}
      </div>
    </SaveErrorContext>
  );
}
