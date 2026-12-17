import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserPlus, X } from 'lucide-react';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  avatarUrl?: string | null;
  bio?: string | null;
  location?: string | null;
  verified?: boolean;
  suspended?: boolean;
}

interface AuthStatusInfo {
  adminClaimed: boolean;
  hasEnvAdminPasscode: boolean;
  googleOAuthConfigured: boolean;
  topAdminEmail: string;
}

// Strictly in-memory session & OAuth token cache (never stored in localStorage/sessionStorage)
let inMemorySessionToken: string | null = null;
let cachedGmailAccessToken: string | null = null;

interface GoogleTokenClient {
  requestAccessToken: (opts?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

interface AuthContextValue {
  authUser: AuthUser | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  authModalOpen: boolean;
  hasGmailAccess: boolean;
  googleOAuthConfigured: boolean;
  openAuthModal: (preferredTab?: 'login' | 'register' | 'claim') => void;
  closeAuthModal: () => void;
  signInWithPassword: (email: string, password: string) => Promise<boolean>;
  registerAccount: (input: {
    email: string;
    password: string;
    displayName: string;
    accountRole?: 'listener' | 'artist' | 'producer';
  }) => Promise<boolean>;
  claimAdminAccount: (input: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<boolean>;
  requestGmailAccessToken: () => Promise<string | null>;
  logout: () => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  getGmailAccessToken: () => string | null;
  clearGmailAccessToken: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function loadGisScript(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (window.google?.accounts?.oauth2) return true;
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.oauth2)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.oauth2));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'login' | 'register' | 'claim'>('login');
  const [hasGmailAccess, setHasGmailAccess] = useState(false);

  const [statusInfo, setStatusInfo] = useState<AuthStatusInfo>({
    adminClaimed: true,
    hasEnvAdminPasscode: false,
    googleOAuthConfigured: Boolean(import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID),
    topAdminEmail: 'polo1energy@gmail.com',
  });

  // Modal form fields
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [registerRole, setRegisterRole] = useState<'listener' | 'artist' | 'producer'>('artist');
  const [modalFeedback, setModalFeedback] = useState<string | null>(null);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const json = (await res.json()) as AuthStatusInfo;
        setStatusInfo(json);
      }
    } catch {
      // Non-blocking status probe
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const openAuthModal = useCallback(
    (preferredTab?: 'login' | 'register' | 'claim') => {
      setModalFeedback(null);
      setAuthError(null);
      if (preferredTab) {
        setModalTab(preferredTab);
      } else if (!statusInfo.adminClaimed && !statusInfo.hasEnvAdminPasscode) {
        setModalTab('claim');
        setEmailInput(statusInfo.topAdminEmail || 'polo1energy@gmail.com');
      } else {
        setModalTab('login');
      }
      setAuthModalOpen(true);
    },
    [statusInfo],
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setModalFeedback(null);
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    setModalFeedback(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        const msg = data.error || 'Invalid credentials.';
        setAuthError(msg);
        setModalFeedback(msg);
        return false;
      }
      inMemorySessionToken = data.token;
      setAuthUser(data.user);
      setPasswordInput('');
      setAuthModalOpen(false);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach authentication server.';
      setAuthError(msg);
      setModalFeedback(msg);
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const registerAccount = useCallback(
    async (input: {
      email: string;
      password: string;
      displayName: string;
      accountRole?: 'listener' | 'artist' | 'producer';
    }): Promise<boolean> => {
      setAuthLoading(true);
      setAuthError(null);
      setModalFeedback(null);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const data = (await res.json().catch(() => ({}))) as {
          token?: string;
          user?: AuthUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          const msg = data.error || 'Unable to register account.';
          setAuthError(msg);
          setModalFeedback(msg);
          return false;
        }
        inMemorySessionToken = data.token;
        setAuthUser(data.user);
        setPasswordInput('');
        setAuthModalOpen(false);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration request failed.';
        setAuthError(msg);
        setModalFeedback(msg);
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [],
  );

  const claimAdminAccount = useCallback(
    async (input: { email: string; password: string; displayName?: string }): Promise<boolean> => {
      setAuthLoading(true);
      setAuthError(null);
      setModalFeedback(null);
      try {
        const res = await fetch('/api/auth/claim-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const data = (await res.json().catch(() => ({}))) as {
          token?: string;
          user?: AuthUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          const msg = data.error || 'Unable to claim administrator credentials.';
          setAuthError(msg);
          setModalFeedback(msg);
          return false;
        }
        inMemorySessionToken = data.token;
        setAuthUser(data.user);
        setStatusInfo((prev) => ({ ...prev, adminClaimed: true }));
        setPasswordInput('');
        setAuthModalOpen(false);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Admin setup request failed.';
        setAuthError(msg);
        setModalFeedback(msg);
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [],
  );

  // Pure browser Google Identity Services OAuth (Zero Firebase) — only active if VITE_GOOGLE_OAUTH_CLIENT_ID is set
  const requestGmailAccessToken = useCallback(async (): Promise<string | null> => {
    const clientId = (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined)?.trim();
    if (!clientId) {
      return null;
    }
    const loaded = await loadGisScript();
    if (!loaded || !window.google?.accounts?.oauth2) {
      return null;
    }
    return new Promise((resolve) => {
      try {
        const client = window.google!.accounts!.oauth2!.initTokenClient({
          client_id: clientId,
          scope: 'https://www.googleapis.com/auth/gmail.send',
          callback: (resp) => {
            if (resp.access_token) {
              cachedGmailAccessToken = resp.access_token;
              setHasGmailAccess(true);
              resolve(resp.access_token);
            } else {
              resolve(null);
            }
          },
        });
        client.requestAccessToken({ prompt: 'consent' });
      } catch {
        resolve(null);
      }
    });
  }, []);

  const logout = useCallback(async () => {
    inMemorySessionToken = null;
    cachedGmailAccessToken = null;
    setHasGmailAccess(false);
    setAuthUser(null);
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!inMemorySessionToken) return {};
    return { Authorization: `Bearer ${inMemorySessionToken}` };
  }, []);

  const getGmailAccessToken = useCallback(() => cachedGmailAccessToken, []);

  const clearGmailAccessToken = useCallback(() => {
    cachedGmailAccessToken = null;
    setHasGmailAccess(false);
  }, []);

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalTab === 'login') {
      await signInWithPassword(emailInput, passwordInput);
    } else if (modalTab === 'register') {
      await registerAccount({
        email: emailInput,
        password: passwordInput,
        displayName: displayNameInput,
        accountRole: registerRole,
      });
    } else {
      await claimAdminAccount({
        email: emailInput,
        password: passwordInput,
        displayName: displayNameInput.trim() || undefined,
      });
    }
  };

  return (
    <AuthContext.Provider
      value={{
        authUser,
        authReady,
        authLoading,
        authError,
        authModalOpen,
        hasGmailAccess,
        googleOAuthConfigured: statusInfo.googleOAuthConfigured,
        openAuthModal,
        closeAuthModal,
        signInWithPassword,
        registerAccount,
        claimAdminAccount,
        requestGmailAccessToken,
        logout,
        getAuthHeaders,
        getGmailAccessToken,
        clearGmailAccessToken,
      }}
    >
      {children}

      {/* Cloudflare-Compliant Session Authentication Modal */}
      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Polo Energy Account Authentication"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="console-panel-double w-full max-w-md rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Polo Energy SQL &amp; Edge Session Auth</span>
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  {modalTab === 'claim'
                    ? 'Initialize Top Admin Access'
                    : modalTab === 'register'
                      ? 'Create Creator or Listener Account'
                      : 'Sign In to Broadcast Network'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close sign-in dialog"
                onClick={closeAuthModal}
                className="rounded-sm p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-md border border-slate-800 bg-slate-950/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setModalTab('login');
                  setModalFeedback(null);
                }}
                className={`flex-1 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                  modalTab === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalTab('register');
                  setModalFeedback(null);
                }}
                className={`flex-1 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                  modalTab === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Register
              </button>
              {!statusInfo.adminClaimed && !statusInfo.hasEnvAdminPasscode && (
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('claim');
                    if (!emailInput) setEmailInput(statusInfo.topAdminEmail || 'polo1energy@gmail.com');
                    setModalFeedback(null);
                  }}
                  className={`flex-1 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                    modalTab === 'claim' ? 'bg-amber-500 text-slate-950' : 'text-amber-300 hover:text-amber-200'
                  }`}
                >
                  Claim Admin
                </button>
              )}
            </div>

            {modalTab === 'claim' && (
              <div className="rounded-md border border-amber-500/40 bg-amber-950/25 p-3 text-xs leading-relaxed text-amber-100">
                First-run setup: set the password for <strong className="font-mono">{statusInfo.topAdminEmail}</strong> (Top Admin + Verified Artist) or <strong className="font-mono">nts4atl@gmail.com</strong>. Credentials are scrypt-hashed in PostgreSQL.
              </div>
            )}

            <form onSubmit={handleModalSubmit} className="space-y-3">
              {(modalTab === 'register' || modalTab === 'claim') && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    {modalTab === 'claim' ? 'Display Name (Optional)' : 'Display / Artist Name'}
                  </label>
                  <input
                    type="text"
                    required={modalTab === 'register'}
                    minLength={2}
                    value={displayNameInput}
                    onChange={(e) => setDisplayNameInput(e.target.value)}
                    placeholder={modalTab === 'claim' ? 'Polo Energy' : 'Your Artist, Producer, or Listener Name'}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Email Address</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder={modalTab === 'claim' ? 'polo1energy@gmail.com' : 'you@example.com'}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  {modalTab === 'login' && statusInfo.hasEnvAdminPasscode
                    ? 'Password or Admin Passcode'
                    : 'Password (min 8 characters)'}
                </label>
                <input
                  type="password"
                  required
                  minLength={modalTab === 'login' ? 1 : 8}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>

              {modalTab === 'register' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Account Role</label>
                  <select
                    value={registerRole}
                    onChange={(e) => setRegisterRole(e.target.value as 'listener' | 'artist' | 'producer')}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  >
                    <option value="artist">Recording Artist (Submit Tracks &amp; Broadcast)</option>
                    <option value="producer">Music Producer (Beat Portfolio &amp; Collabs)</option>
                    <option value="listener">Listener (Playlists, Favorites &amp; Awards Voting)</option>
                  </select>
                </div>
              )}

              {modalFeedback && (
                <div className="rounded-md border border-rose-500/40 bg-rose-950/35 p-2.5 text-xs text-rose-200">
                  {modalFeedback}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeAuthModal}
                  className="tactile-btn rounded-md px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {modalTab === 'claim' ? (
                    <KeyRound className="h-3.5 w-3.5" />
                  ) : modalTab === 'register' ? (
                    <UserPlus className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {authLoading
                      ? 'Verifying...'
                      : modalTab === 'claim'
                        ? 'Set Admin Password & Enter'
                        : modalTab === 'register'
                          ? 'Create Account'
                          : 'Sign In'}
                  </span>
                </button>
              </div>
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
