'use client'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { setAccessTokenGetter } from "@/lib/axios";
import { setAccessTokenGetter as setAccessTokenApi } from "@/lib/api";
import { registerSessionRefresh } from "@/lib/session-retry";
import { useRouter } from "next/navigation";
import { withRefreshMutex } from "../util/auth/refresh-mutex";
import { clearAllCookies } from "@/util";
import { useCharacterStore } from "@/components/characterStore";
import { toast } from "@/components/toast";

export interface Session {
  id: string;
  provider: 'bnet_oauth' | 'discord_oauth';
  createdAt: string;
  lastUsedAt: string;
  ipAddress: string;
  userAgent: string;
  isCurrent: boolean;
}

export interface User {
  id: string;
  roles: string[];
  provider: 'bnet_oauth' | 'discord_oauth' | 'temporal';
  permissions: string[];
  isTemporal?: boolean;
  isAdmin?: boolean;
  isBanned?: boolean;
}

type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E }

type AuthResult<T> = Result<T, AuthError>;

type AuthError =
  | { type: 'network'; message: string }
  | { type: 'unauthorized'; message: string }
  | { type: 'expired'; message: string };

interface AuthContextType {
  accessToken: string | null;
  isAuthenticated: boolean;
  authReady: boolean;
  user: User | null;
  login: (provider: 'bnet' | 'discord', redirectTo?: string) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshToken: () => Promise<{ accessToken?: string, ok: boolean }>;
  getSessions: () => Promise<Session[]>;
  revokeSession: (sessionId: string) => Promise<AuthResult<undefined>>;
}

function jwtDecode(accessToken: string) {
  try {
    const payload = accessToken.split('.')[1]
    return JSON.parse(atob(payload))
  } catch { return {} as any }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children, hasRefreshCookie }: { children: ReactNode, hasRefreshCookie: boolean }) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const currentToken = useRef<string | null>(null);
  const canRefresh = useRef(hasRefreshCookie);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const refreshTimerRef = useRef<NodeJS.Timeout>(null);
  const router = useRouter();

  const REFRESH_THRESHOLD = 500;

  const applyToken = useCallback((token: string | null) => {
    canRefresh.current = !!token;
    currentToken.current = token;
    setAccessToken(token);
    if (!token) {
      setUser(null);
      return;
    }
    const decoded = jwtDecode(token);
    setUser({
      id: decoded.sub,
      roles: decoded.custom_roles,
      provider: decoded.provider,
      permissions: decoded.permissions || [],
      isTemporal: decoded.isTemporal,
      isAdmin: decoded.isAdmin,
      isBanned: decoded.isBanned
    });
  }, []);

  useEffect(() => {
    const { clear, syncSelection } = useCharacterStore.getState();
    clear();
    if (!user?.id) return;
    let active = true;
    const sync = () => {
      if (document.visibilityState === 'visible') {
        void syncSelection().catch(() => {
          if (active) toast.error({
            title: 'Could not verify your active character.',
            description: <button type="button" onClick={sync}>Retry</button>
          });
        });
      }
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', sync);
    };
  }, [user?.id]);

  const refreshToken = useCallback(async () => withRefreshMutex(async () => {
    if (!canRefresh.current) return { ok: false };
    const res = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include'
    });

    if (!canRefresh.current) return { ok: false };
    if (!res.ok) {
      if (res.status === 401) {
        applyToken(null);
        return { ok: false, unauthorized: true };
      }
      console.error('Token refresh failed', (await res.text()) ?? 'N/A', res.status, res.statusText);
      return { ok: false };
    }

    const { accessToken, redirectTo } = await res.json();

    if (redirectTo) {
      const currentPath = window.location.pathname;
      const url = new URL(redirectTo, window.location.origin);
      url.searchParams.set('redirectedFrom', currentPath);
      window.location.href = url.toString();
      return { ok: false };
    }
    if (!accessToken) {
      return { ok: false };
    }

    applyToken(accessToken);
    return { ok: true, accessToken };
  }), [applyToken]);

  useEffect(() => {
    setAccessTokenGetter(() => currentToken.current);
    setAccessTokenApi(() => currentToken.current);
    return registerSessionRefresh(refreshToken);
  }, [refreshToken]);

  useEffect(() => {
    if (!accessToken) return;

    const decoded = jwtDecode(accessToken);
    const expiresIn = decoded.exp * 1000 - Date.now();
    const refreshAt = Math.max(0, expiresIn + REFRESH_THRESHOLD);
    refreshTimerRef.current = setTimeout(() => {
      refreshToken()
    }, refreshAt);

    return () => (refreshTimerRef.current ? clearTimeout(refreshTimerRef.current) : void 0);
  }, [accessToken]);

  useEffect(() => {
    if (!canRefresh.current) {
      setAuthReady(true);
      return;
    }
    refreshToken().finally(() => setAuthReady(true));
  }, [refreshToken]);

  // Listen for auth success messages from OAuth popup windows
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === 'AUTH_SUCCESS') {
        canRefresh.current = true;
        refreshToken().catch((err) => {
          console.error('Failed to refresh token after login:', err);
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [refreshToken]);

  // Listen for auth changes from other tabs/windows
  useEffect(() => {
    const bc = new BroadcastChannel('auth')
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'refreshed' && e.data.accessToken) {
        applyToken(e.data.accessToken);
      }
      if (e.data?.type === 'refresh-failed') {
        applyToken(null);
      }
    }
    bc.addEventListener('message', onMsg)
    return () => bc.removeEventListener('message', onMsg)
  }, [applyToken]);



  const logout = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/revoke', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}),
          'Content-Type': 'application/json'
        }
      });
    } finally {
      // Server clears httpOnly cookies; clear non-httpOnly cookies & storage client-side
      clearAllCookies();
      sessionStorage?.clear();
      localStorage?.clear();
      applyToken(null);
      router.refresh();
    }
  }, [accessToken, router, applyToken]);

  const logoutAll = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/revoke_all', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {})
        }
      });
    } finally {
      // Server clears httpOnly cookies; clear non-httpOnly cookies & storage client-side
      clearAllCookies();
      sessionStorage?.clear();
      localStorage?.clear();
      applyToken(null);
      router.refresh();
    }
  }, [accessToken, router, applyToken]);

  const login = useCallback((provider: 'bnet' | 'discord', redirectTo?: string) => {
    const currentPath = redirectTo || window.location.pathname;
    const url = `/api/v1/oauth/${provider}/auth?redirectedFrom=${encodeURIComponent(currentPath)}&windowOpener=true`;

    // Open OAuth in a popup window
    const width = 600;
    const height = 700;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    const popup = window.open(
      url,
      'Login',
      `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes,resizable=yes`
    );

    // Fallback: if popup was blocked, redirect in the current window
    if (!popup || popup.closed || typeof popup.closed === 'undefined') {
      console.warn('Popup was blocked, falling back to redirect');
      window.location.href = `/api/v1/oauth/${provider}/auth?redirectedFrom=${encodeURIComponent(currentPath)}`;
    }
  }, [accessToken, router]);

  const getSessions = useCallback(async (): Promise<Session[]> => {
    if (!accessToken) {
      throw new Error('Not authenticated');
    }

    const res = await fetch('/api/v1/auth/sessions', {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });

    if (!res.ok) {
      throw new Error('Failed to fetch sessions');
    }

    const data = await res.json();

    // Map backend response to frontend Session interface
    return data.sessions?.map((session: any) => ({
      id: session.id,
      provider: session.provider,
      createdAt: session.createdAt,
      lastUsedAt: session.lastUsedAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      isCurrent: session.isCurrentSession
    })) || [];
  }, [accessToken]);

  const revokeSession = useCallback(async (sessionId: string): Promise<AuthResult<undefined>> => {
    if (!accessToken) {
      return { success: false, error: { type: 'unauthorized', message: 'Not authenticated' } };
    }

    const res = await fetch('/api/v1/auth/revoke', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ token_jti: sessionId })
    });

    if (!res.ok) {
      return { success: false, error: { type: 'network', message: 'Failed to revoke session' } };
    }

    return { success: true, data: undefined };
  }, [accessToken]);

  return (
    <AuthContext.Provider value={{
      accessToken,
      isAuthenticated: !!accessToken,
      authReady,
      user,
      login,
      logout,
      logoutAll,
      refreshToken,
      getSessions,
      revokeSession
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
