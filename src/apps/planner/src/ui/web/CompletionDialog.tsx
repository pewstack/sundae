import { parseKey } from '@sundae/app-songs/contracts';
import { KeySelect } from '@sundae/app-songs/ui/web';
import { Alert } from '@sundae/design-system/components/alert';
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
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { CheckCircleIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  Completion,
  CompletionActions,
  MusicActions,
  Performance,
  PlannerResult,
  Volunteer,
} from '../../contracts';
import { maxItems } from '../../Order';
import { LibrarySong } from './LibrarySong';
import { MemberSelect } from './MusicFields';
import { useDialogGuard } from './PlannerGuard';

function PerformanceRow(props: {
  song: Performance;
  members?: Volunteer[];
  onChange: (value: Performance) => void;
  onRemove: () => void;
}) {
  const { song, onChange } = props;
  const t = useTranslations('Planner');
  const key = song.revisionId && parseKey(song.key);
  return (
    <li className="grid min-w-0 gap-2 py-3 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-heading-4">{song.title || t('song')}</h4>
        {song.added ? (
          <Button variant="ghost" onClick={props.onRemove}>
            {t('remove_item')}
          </Button>
        ) : (
          <Label>
            <Checkbox
              checked={song.skipped}
              onCheckedChange={(checked) => {
                onChange({ ...song, skipped: Boolean(checked) });
              }}
            />
            {t('skipped')}
          </Label>
        )}
      </div>
      {song.added && <span className="text-caption text-primary">{t('performed_added')}</span>}
      {!song.skipped && (
        <div className="flex min-w-0 flex-wrap items-end gap-3">
          {song.added && !song.revisionId && (
            <Field label={t('item_title')} className="basis-full">
              <Input
                required
                maxLength={300}
                value={song.title}
                onChange={(event) => {
                  onChange({ ...song, title: event.target.value });
                }}
              />
            </Field>
          )}
          {key ? (
            <Label className="grid gap-1">
              {t('song_key')}
              <KeySelect
                label={t('song_key')}
                value={key}
                onChange={(value) => {
                  onChange({ ...song, key: value });
                }}
              />
            </Label>
          ) : (
            <Field label={t('song_key')} className="w-24">
              <Input
                maxLength={20}
                value={song.key}
                onChange={(event) => {
                  onChange({ ...song, key: event.target.value });
                }}
              />
            </Field>
          )}
          <MemberSelect
            members={props.members}
            leader={song.leader}
            memberId={song.memberId}
            onChange={(person) => {
              onChange({
                ...song,
                memberId: person?.userId,
                leader: person?.name ?? '',
              });
            }}
          />
          {!song.memberId && (
            <Field label={t('leader')} className="flex-auto basis-36">
              <Input
                maxLength={160}
                value={song.leader}
                onChange={(event) => {
                  onChange({ ...song, leader: event.target.value });
                }}
              />
            </Field>
          )}
        </div>
      )}
    </li>
  );
}

type ReportProps = {
  time: string;
  members?: Volunteer[];
  actions: CompletionActions;
  music?: MusicActions;
};

function ReportEditor(
  props: ReportProps & {
    report: Completion;
    guard: ReturnType<typeof useDialogGuard>;
    onClose: () => void;
  },
) {
  const t = useTranslations('Planner');
  const base = props.report;
  const { guard } = props;
  const { pending } = guard;
  const [songs, setSongs] = useState(base.songs);
  const [undo, setUndo] = useState(false);
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();

  function updateSongs(next: Performance[]) {
    guard.markDirty();
    setSongs(next);
  }

  async function save() {
    setError(undefined);
    const result = await guard.submit(
      props.actions
        .save({ ...base, songs: undo ? [] : songs, undo })
        .catch(() => 'failed' as const),
    );
    if (result === 'ok') {
      props.onClose();
    } else {
      setError(result);
    }
  }
  return (
    <DialogContent
      data-private=""
      className="sm:max-w-2xl"
      onInteractOutside={(event) => {
        event.preventDefault();
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {t(base.token ? 'correct_service' : 'complete_service')} · {props.time}
        </DialogTitle>
        <DialogDescription>{t('completion_hint')}</DialogDescription>
      </DialogHeader>
      <form
        className="grid min-w-0 gap-3"
        data-unsaved={guard.dirty}
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending) {
            void save();
          }
        }}
      >
        <fieldset disabled={pending} className="grid min-w-0 gap-3">
          {undo ? (
            <Alert variant="warning">{t('undo_hint')}</Alert>
          ) : (
            <>
              <ol className="divide-y divide-border">
                {songs.map((song, index) => (
                  <PerformanceRow
                    key={song.id}
                    song={song}
                    members={props.members}
                    onChange={(value) => {
                      updateSongs(songs.with(index, value));
                    }}
                    onRemove={() => {
                      updateSongs(songs.toSpliced(index, 1));
                    }}
                  />
                ))}
              </ol>
              {songs.length < maxItems * 2 && (
                <div className="flex flex-wrap gap-2">
                  {props.music && (
                    <LibrarySong
                      music={props.music}
                      onChange={({ id, title, revisionId, key }) => {
                        updateSongs([
                          ...songs,
                          {
                            id,
                            title,
                            revisionId,
                            key,
                            leader: '',
                            added: true,
                            skipped: false,
                          },
                        ]);
                      }}
                    />
                  )}
                  <Button
                    variant="outline"
                    onClick={() => {
                      updateSongs([
                        ...songs,
                        {
                          id: crypto.randomUUID(),
                          title: '',
                          key: '',
                          leader: '',
                          added: true,
                          skipped: false,
                        },
                      ]);
                    }}
                  >
                    {t('add_manual')}
                  </Button>
                </div>
              )}
            </>
          )}
          {base.token && (
            <Button
              variant="ghost"
              onClick={() => {
                guard.markDirty();
                setUndo(!undo);
              }}
            >
              {t(undo ? 'correct_service' : 'undo_service')}
            </Button>
          )}
        </fieldset>
        {error && <Alert variant="destructive">{t(error)}</Alert>}
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={pending} variant="outline">
              {t('close')}
            </Button>
          </DialogClose>
          <Button type="submit" variant={undo ? 'destructive' : 'default'} loading={pending}>
            {t(undo ? 'confirm_undo' : 'confirm_service')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function CompletionDialog(props: ReportProps & { serviceId: string; completed: boolean }) {
  const [base, setBase] = useState<Completion | 'loading' | null>();
  const request = useRef(0);
  const t = useTranslations('Planner');
  const title = t(props.completed ? 'correct_service' : 'complete_service');
  function close() {
    request.current += 1;
    setBase(undefined);
  }

  async function load() {
    request.current += 1;
    const generation = request.current;
    setBase('loading');
    const result = await props.actions.load(props.serviceId).catch(() => null);
    if (generation === request.current) {
      setBase(result);
    }
  }

  const guard = useDialogGuard(close);
  return (
    <Dialog
      open={base !== undefined}
      onOpenChange={(open) => {
        if (open) {
          void load();
        } else {
          guard.dismiss();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <CheckCircleIcon aria-hidden="true" />
          {title} · {props.time}
        </Button>
      </DialogTrigger>
      {guard.confirmation}
      {base === 'loading' || base === null ? (
        <DialogContent data-private="">
          <DialogHeader>
            <DialogTitle>
              {title} · {props.time}
            </DialogTitle>
            <DialogDescription asChild>
              <output>{t(base === 'loading' ? 'loading' : 'unavailable')}</output>
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      ) : (
        base && <ReportEditor {...props} report={base} guard={guard} onClose={close} />
      )}
    </Dialog>
  );
}
