import type { Me } from '@gcal/shared';
import type { ReactNode } from 'react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import type { MeResult } from '@api/auth';
import { getMe, logout as apiLogout } from '@api/auth';

type SessionState = { status: 'loading' } | MeResult;

type SessionContextValue = {
  session: SessionState;
  me?: Me;
  /** Asks the backend again, e.g. once a display has been linked. */
  reload: () => Promise<void>;
  /** An API call answered 401: the session is gone. */
  signedOut: () => void;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: 'loading' });

  const reload = useCallback(async () => {
    setSession(await getMe());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getMe().then((result) => {
      if (!cancelled) setSession(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Offline at startup (e.g. the display booted before the wifi): keep trying.
  useEffect(() => {
    if (session.status !== 'offline') return;
    const timer = window.setTimeout(() => void reload(), 30_000);
    return () => window.clearTimeout(timer);
  }, [session, reload]);

  const signedOut = useCallback(() => setSession({ status: 'anonymous' }), []);

  const logout = useCallback(async () => {
    await apiLogout();
    setSession({ status: 'anonymous' });
  }, []);

  const me = session.status === 'signedIn' ? session.me : undefined;

  return (
    <SessionContext.Provider value={{ session, me, reload, signedOut, logout }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
