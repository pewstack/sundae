export type Restriction = {
  userId: string;
  serviceTypeIds: string[] | null;
  assignedOnly: boolean;
};

export type ServiceType = {
  id: string;
  version: number;
  name: string;
  venue: string;
  timezone: string;
  time: string;
};

export type ServiceTypesSnapshot = {
  timezone: string;
  types: ServiceType[];
  canCreate: boolean;
  canEdit: boolean;
};

export type SaveServiceType = (
  serviceType: ServiceType,
) => Promise<'ok' | 'duplicate_type' | 'invalid' | 'conflict' | 'unavailable'>;
