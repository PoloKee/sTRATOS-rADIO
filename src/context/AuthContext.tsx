import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { syncUserProfileToFirestore } from '../services/artistPortalService';

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;
let isSigningIn = false;

interface AuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  hasGmailAccess: boolean;
  signInWithGoogle: () => Promise<string | null>;
  logout: () => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  getGmailAccessToken: () => string | null;
  clearGmailAccessToken: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasGmailAccess, setHasGmailAccess] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        if (!cachedGmailAccessToken && !isSigningIn) {
          setHasGmailAccess(false);
        }
        void syncUserProfileToFirestore(user).catch((err) => {
          console.error('Firestore profile sync failed:', err);
        });
      } else {
        cachedGmailAccessToken = null;
        setHasGmailAccess(false);
      }
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<string | null> => {
    setAuthLoading(true);
    setAuthError(null);
    isSigningIn = true;
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        cachedGmailAccessToken = credential.accessToken;
        setHasGmailAccess(true);
        return credential.accessToken;
      }
      return null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthError(msg);
      return null;
    } finally {
      isSigningIn = false;
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthLoading(true);
    try {
      await signOut(auth);
      cachedGmailAccessToken = null;
      setHasGmailAccess(false);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!auth.currentUser) return {};
    const token = await auth.currentUser.getIdToken();
    return { Authorization: `Bearer ${token}` };
  }, []);

  const getGmailAccessToken = useCallback(() => cachedGmailAccessToken, []);

  const clearGmailAccessToken = useCallback(() => {
    cachedGmailAccessToken = null;
    setHasGmailAccess(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        authLoading,
        authError,
        hasGmailAccess,
        signInWithGoogle,
        logout,
        getAuthHeaders,
        getGmailAccessToken,
        clearGmailAccessToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
