import { Button } from '@sundae/design-system/components/button';
import { RadioIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  Collection,
  SessionHost,
  SessionRequest,
  SessionResult,
  StagePosition,
} from '../../contracts';

export type StageSession = {
  collectionId: string;
  version: number;
  canEdit: boolean;
  send: SessionHost;
  revoke: () => void;
};

export function sharedSession(options: {
  collection?: Collection;
  canEdit: boolean;
  send?: SessionHost;
  revoke: () => void;
}): StageSession | undefined {
  const { collection, canEdit, send, revoke } = options;
  return collection?.isPublic && send
    ? { collectionId: collection.id, version: collection.version, canEdit, send, revoke }
    : undefined;
}

type Connection = { role: 'lead' | 'follow' | 'paused'; sessionId?: string };
type Notice = Exclude<SessionResult['status'], 'live'> | 'offline' | 'none';

function endOnExit(host: StageSession, sessionId: string) {
  const { collectionId, version } = host;
  const request = { type: 'end', collectionId, version, sessionId } as const;
  async function release() {
    try {
      await host.send(request);
    } catch {
      // Expiration also ends a session when the network is down.
    }
  }
  function end() {
    void release();
  }
  window.addEventListener('pagehide', end);
  return () => {
    window.removeEventListener('pagehide', end);
    end();
  };
}

export function useStageSession(props: {
  session?: StageSession;
  position: StagePosition;
  onFollow: (position: StagePosition) => void;
}) {
  const { session, position } = props;
  const [connection, setConnection] = useState<Connection>();
  const [notice, setNotice] = useState<Notice>();
  const serial = useRef(0);
  const { role, sessionId } = connection ?? {};
  const { collectionId, version } = session ?? {};
  const leading = role === 'lead' && sessionId;
  const entry = leading ? position.id : undefined;
  const occurrence = leading ? position.occurrence : undefined;
  const current = useEffectEvent(() => props);

  // The leader publishes immediately on movement. A missed response cannot rewind a
  // newer cue, and retries use only the current position. Paused readers still verify access.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    async function sync() {
      const { session: host, position: start } = current();
      if (!host || !role || !collectionId || !version) {
        return;
      }
      const target = { collectionId, version };
      try {
        let request: SessionRequest;
        if (role !== 'lead') {
          request = { ...target, type: 'read', sessionId };
        } else if (sessionId && entry) {
          serial.current += 1;
          request = {
            ...target,
            type: 'cue',
            sessionId,
            serial: serial.current,
            position: { id: entry, occurrence },
          };
        } else {
          request = { ...target, type: 'start', position: start };
        }
        const result = await host.send(request, signal);
        if (signal.aborted) {
          return;
        }
        if (result.status !== 'live') {
          setConnection(undefined);
          setNotice(result.status === 'ended' && !sessionId ? 'none' : result.status);
          if (result.status === 'unavailable') {
            host.revoke();
          }
          return;
        }
        setNotice(undefined);
        if (role === 'follow') {
          current().onFollow(result.position);
        }
        if (!sessionId) {
          setConnection({ role, sessionId: result.sessionId });
          return;
        }
      } catch {
        if (signal.aborted) {
          return;
        }
        setNotice('offline');
        if (!sessionId) {
          setConnection(undefined);
          return;
        }
      }
      timer = window.setTimeout(sync, role === 'lead' ? 4000 : 1000);
    }
    void sync();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [role, sessionId, collectionId, version, entry, occurrence]);

  // Closing stage mode or leaving the page also releases the session. A crashed
  // or disconnected leader stops renewing the database lease.
  useEffect(() => {
    const { session: host } = current();
    return leading && host ? endOnExit(host, leading) : undefined;
  }, [leading]);

  function pause() {
    if (connection?.role === 'follow') {
      setConnection({ ...connection, role: 'paused' });
    }
  }

  function change(next?: Connection) {
    setNotice(undefined);
    setConnection(next);
  }
  return { connection, notice, pause, change };
}

export function SessionControls(props: ReturnType<typeof useStageSession> & { canEdit: boolean }) {
  const t = useTranslations('Songs');
  const { connection, notice, change } = props;
  const { role, sessionId } = connection ?? {};
  const roles = {
    lead: t('session_leading'),
    paused: t('session_paused'),
    follow: t('session_following'),
  };
  const notices = {
    busy: t('session_busy'),
    ended: t('session_ended'),
    none: t('session_none'),
    denied: t('session_denied'),
    offline: t('session_offline'),
    stale: t('session_stale'),
    invalid: t('session_stale'),
    unavailable: t('unavailable'),
  };
  return (
    <div className="flex flex-wrap items-center gap-1">
      {notice && <output className="w-full text-body-sm text-warning">{notices[notice]}</output>}
      {connection ? (
        <>
          <output className="me-auto flex items-center gap-1 text-label text-primary">
            <RadioIcon aria-hidden="true" className="size-4" />
            {sessionId ? roles[connection.role] : t('session_connecting')}
          </output>
          {sessionId && role !== 'lead' && (
            <Button
              size="sm"
              className="min-h-11"
              variant="outline"
              onClick={() => {
                change({ role: role === 'paused' ? 'follow' : 'paused', sessionId });
              }}
            >
              {t(role === 'paused' ? 'session_resume' : 'session_pause')}
            </Button>
          )}
          <Button
            size="sm"
            className="min-h-11"
            variant="ghost"
            disabled={!sessionId}
            onClick={() => {
              change();
            }}
          >
            {t(role === 'lead' ? 'session_end' : 'session_leave')}
          </Button>
        </>
      ) : (
        <>
          {props.canEdit && (
            <Button
              size="sm"
              className="min-h-11"
              variant="outline"
              onClick={() => {
                change({ role: 'lead' });
              }}
            >
              <RadioIcon aria-hidden="true" />
              {t('session_start')}
            </Button>
          )}
          <Button
            size="sm"
            className="min-h-11"
            variant="ghost"
            onClick={() => {
              change({ role: 'follow' });
            }}
          >
            {t('session_join')}
          </Button>
        </>
      )}
    </div>
  );
}
