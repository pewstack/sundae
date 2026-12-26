import type { OrderItem } from './index';

export type LiveTime = { serviceId: string; start: number };
export type LiveSlot = LiveTime & { label: string; timezone: string; previous?: boolean };
export type LiveAudience = 'confidence' | 'backstage';
export type LiveCommand =
  | { type: 'start' | 'takeover' | 'pause' | 'resume' | 'end' | 'skip' }
  | { type: 'go'; itemId: string }
  | { type: 'cue' | 'reply'; text: string };

export type LiveMessage = {
  author: string;
  type: 'cue' | 'reply';
  text: string;
  at: number;
  item: number;
};

export type LiveItem = Pick<OrderItem, 'id' | 'section' | 'title' | 'duration'> & {
  elapsed: number;
  result: 'pending' | 'played' | 'skipped';
};

export type LiveBoard = {
  status: 'waiting' | 'running' | 'paused' | 'ended';
  current?: string;
  next?: string;
  duration: number;
  elapsed: number;
  total: number;
  following: number;
  since: number;
  timezone: string;
  backstage?: {
    token: string;
    canDirect: boolean;
    controlling: boolean;
    director?: string;
    activeCue?: string;
    items: LiveItem[];
    index: number;
    messages: LiveMessage[];
    cues?: string[];
    nextCues?: string[];
    publishedAt: number;
    startedAt?: number;
    republished: boolean;
  };
};

export type LiveRequest = LiveTime & { device: string };
export type LivePoll = LiveRequest & { known?: string };
export type LiveChange = LiveRequest & { token: string; command: LiveCommand };
export type LiveActions = {
  load: (
    poll: LivePoll,
    signal: AbortSignal,
  ) => Promise<{ now: number; stamp: string; board?: LiveBoard } | null>;
  change?: (input: LiveChange, signal: AbortSignal) => Promise<'ok' | 'unavailable' | 'conflict'>;
};
