import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { X } from 'lucide-react';
import { getSessionToken, sessionAuthHeaders, setSessionToken } from '../lib/session';

// Email + password accounts served by this app's own Express API
// (/api/auth/*, PostgreSQL users table). No third-party identity provider.

export interface SessionUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  avatarUrl: string | null;
  verified: boolean;
}

interface AuthContextValue {
  currentUser: SessionUser | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  /** Opens the sign-in / create-account dialog. Resolves true on success. */
  openSignIn: () => Promise<boolean>;
  logout: () => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bootstrapToken, setBootstrapToken] = useState('');
  const resolverRef = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!getSessionToken()) {
        setAuthReady(true);
        return;
      }
      try {
        const res = await fetch('/api/auth/me', { headers: sessionAuthHeaders() });
        if (!res.ok) throw new Error('Session expired');
        const data = (await res.json()) as { user: SessionUser };
        if (!cancelled) setCurrentUser(data.user);
      } catch {
        setSessionToken(null);
        if (!cancelled) setCurrentUser(null);
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const closeDialog = useCallback((ok: boolean) => {
    setDialogOpen(false);
    setPassword('');
    setBootstrapToken('');
    resolverRef.current?.(ok);
    resolverRef.current = null;
  }, []);

  const openSignIn = useCallback((): Promise<boolean> => {
    setAuthError(null);
    setDialogOpen(true);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(mode === 'login' ? '/api/auth/login' : '/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'login'
            ? { email: email.trim(), password }
            : {
                email: email.trim(),
                password,
                displayName: displayName.trim(),
                ...(bootstrapToken.trim() ? { bootstrapToken: bootstrapToken.trim() } : {}),
              },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: SessionUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Sign-in failed. Please try again.');
      }
      setSessionToken(data.token);
      setCurrentUser(data.user);
      closeDialog(true);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = useCallback(async () => {
    setAuthLoading(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: sessionAuthHeaders() }).catch(
        () => null,
      );
      setSessionToken(null);
      setCurrentUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    return sessionAuthHeaders();
  }, []);

  return (
    <AuthContext.Provider
      value={{ currentUser, authReady, authLoading, authError, openSignIn, logout, getAuthHeaders }}
    >
      {children}

      {dialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sign in to Polo Energy AI Radio"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="console-panel-double w-full max-w-md rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-2xl font-bold text-white">
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </h3>
              <button
                type="button"
                onClick={() => closeDialog(false)}
                className="rounded-sm p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Display Name</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Email</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  Password{mode === 'register' ? ' (at least 10 characters)' : ''}
                </label>
                <input
                  type="password"
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              {mode === 'register' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    First-Admin Setup Code (only for the station owner&apos;s first account)
                  </label>
                  <input
                    type="password"
                    autoComplete="off"
                    value={bootstrapToken}
                    onChange={(e) => setBootstrapToken(e.target.value)}
                    placeholder="Leave blank for a regular account"
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
              )}
              {authError && (
                <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="tactile-btn-primary w-full rounded-md px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {authLoading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setAuthError(null);
                }}
                className="w-full text-center text-xs text-blue-300 hover:text-blue-200"
              >
                {mode === 'login'
                  ? 'New here? Create an account'
                  : 'Already have an account? Sign in'}
              </button>
            </form>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
