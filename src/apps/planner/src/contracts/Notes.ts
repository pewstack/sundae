export type Restriction = {
  userId: string;
  serviceTypeIds: string[] | null;
  assignedOnly: boolean;
};

export type NoteCategory = {
  id: string;
  name: string;
  scope: 'plan' | 'item' | 'both';
  archived: boolean;
};

export type NoteInput = {
  id: string;
  categoryId: string;
  itemId?: string;
  audience: 'everyone' | 'team' | 'private';
  teamId?: string;
  text: string;
};

export type PlanNote = NoteInput & { category: string; team?: string };

export type NoteOptions = {
  categories: NoteCategory[];
  teams: { id: string; name: string }[];
  version: number;
};

export type PlannerSettings = {
  version: number;
  categories: NoteCategory[];
  people: { userId: string; name: string; restriction?: Restriction }[];
};

export type SettingsChange =
  | { type: 'category'; version: number; category: NoteCategory }
  | { type: 'access'; version: number; restriction: Restriction };
