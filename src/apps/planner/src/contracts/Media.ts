export const attachmentLimit = 500;
export const mediaLimit = 256 * 1024 * 1024;
export const mediaResource = 'planner-media';

export type MediaPin = {
  fileId: string;
  itemId?: string;
  recurring?: boolean;
  positionId?: string;
  teamId?: string;
  roleId?: string;
  audience?: string;
};

export type MediaFile = {
  id: string;
  filename: string;
  revision: number;
  contentType: string;
  size: number;
  url: string;
};

export type Attachment = MediaFile &
  Pick<MediaPin, 'itemId' | 'recurring' | 'audience' | 'positionId' | 'teamId'>;
export type MediaChoice = { id: string; label: string; teamId?: string };
export type MediaTarget = {
  type: 'plan' | 'service';
  id: string;
  version: number;
  itemId?: string;
};

export type MediaChange =
  | { type: 'rename'; assetId: string; title: string }
  | { type: 'delete'; fileId: string }
  | {
      type: 'attach' | 'detach';
      target: MediaTarget;
      fileId: string;
      replace?: string;
      positionId?: string;
      teamId?: string;
    };

export type MediaResult =
  | 'ok'
  | 'invalid'
  | 'unavailable'
  | 'conflict'
  | 'failed'
  | 'media_used'
  | 'media_duplicate'
  | 'media_size'
  | 'media_format';

export type MediaLibrary = {
  results: (MediaFile & { title: string; assetId: string; deleting: boolean })[];
  more: boolean;
};

export type MediaActions = {
  churchId: string;
  userId: string;
  search: (input: { query: string; page: number }) => Promise<MediaLibrary | null>;
  change: (change: MediaChange) => Promise<MediaResult>;
};
