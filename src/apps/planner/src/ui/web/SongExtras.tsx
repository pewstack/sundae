'use client';

import type { Song } from '@sundae/app-songs/contracts';
import type { SongPlanActions } from '../../contracts';
import { SongHistoryPanel } from './HistoryWorkspace';
import { AddToPlan } from './MusicDialog';

export function SongExtras(props: {
  actions: SongPlanActions;
  song: Song;
  performanceKey: Song['key'];
}) {
  return (
    <div className="grid gap-3 print:hidden">
      <SongHistoryPanel
        key={props.song.songId}
        songId={props.song.songId}
        load={props.actions.history}
      />
      <AddToPlan key={props.song.revisionId} {...props} />
    </div>
  );
}
