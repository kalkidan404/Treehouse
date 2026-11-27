import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { apiClient } from '../lib/axios';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  role: 'USER' | 'ADMIN';
  bio: string | null;
  city: string | null;
  country: string | null;
  locationVisibility: 'PUBLIC' | 'HIDDEN';
  currentReadingTitle: string | null;
  currentReadingAuthor: string | null;
  interests: Array<{ id: number; slug: string; name: string }>;
  createdAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  /** Access token kept in memory — never in localStorage */
  accessToken: string | null;
  /** true during the initial session-restore call */
  loading: boolean;
  setSession: (user: AuthUser, token: string) => void;
  clearSession: () => void;
  updateUser: (patch: Partial<AuthUser>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Expose the token ref so the axios interceptor can read it without stale closures
  const tokenRef = useRef<string | null>(null);

  const setSession = useCallback((u: AuthUser, token: string) => {
    tokenRef.current = token;
    setUser(u);
    setAccessToken(token);
  }, []);

  const clearSession = useCallback(() => {
    tokenRef.current = null;
    setUser(null);
    setAccessToken(null);
  }, []);

  const updateUser = useCallback((patch: Partial<AuthUser>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  // Restore session on mount via the httpOnly-cookie refresh endpoint
  useEffect(() => {
    apiClient
      .post<{ data: { user: AuthUser; accessToken: string } }>('/auth/refresh')
      .then((res) => {
        setSession(res.data.data.user, res.data.data.accessToken);
      })
      .catch(() => {
        // No valid session — that's fine for guests
      })
      .finally(() => setLoading(false));
  }, [setSession]);

  return (
    <AuthContext.Provider
      value={{ user, accessToken, loading, setSession, clearSession, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/**
 * Exported ref accessor used by the axios interceptor so it always reads
 * the latest token without needing to be inside a React component.
 */
let _tokenGetter: (() => string | null) | null = null;
export function registerTokenGetter(fn: () => string | null) {
  _tokenGetter = fn;
}
export function getStoredToken(): string | null {
  return _tokenGetter?.() ?? null;
}
