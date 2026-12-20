export type SongsSection = 'library' | 'setlists' | 'drafts';

export type SongsView = {
  search?: string;
  song?: string;
  set?: string;
};

export type SongsNavigation = {
  view: SongsView;
  getLink?: (view: SongsView) => string;
  onNavigate: (view: SongsView, options?: { replace: boolean }) => void;
};
