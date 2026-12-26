'use client';

import { OfflineCollections } from '@sundae/app-songs/ui/web';
import { downloadHost } from '@/libs/SongsDownloads';

export function SongsReaderHost() {
  return <OfflineCollections host={downloadHost} />;
}
