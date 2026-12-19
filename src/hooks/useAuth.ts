import { useCallback, useEffect, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirebaseAuth, googleAuthProvider, isFirebaseConfigured } from '../lib/firebase';

function mapAuthError(err: unknown): string | null {
  const code = (err as { code?: string })?.code;
  if (code === 'auth/popup-closed-by-user') return null;
  if (code === 'auth/popup-blocked') {
    return 'Prohlížeč zablokoval přihlašovací okno. Povol vyskakovací okna pro tuto stránku a zkus to znovu.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Přihlášení přes Google zatím není zapnuté ve Firebase Console (Authentication → Sign-in method → Google).';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Tato doména není povolená ve Firebase Console (Authentication → Settings → Authorized domains).';
  }
  return err instanceof Error ? err.message : 'Přihlášení se nezdařilo.';
}

export function useAuth() {
  const isFirebaseReady = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(isFirebaseReady);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setIsLoading(false);
      return;
    }

    // Zpracuje případný návrat z fallback přesměrování (signInWithRedirect)
    getRedirectResult(auth).catch((err) => {
      const msg = mapAuthError(err);
      if (msg) setError(msg);
    });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setError('Firebase není nakonfigurován.');
      return;
    }

    setError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      // Pokud prohlížeč zablokoval popup (často na mobilu nebo v přísných prohlížečích),
      // automaticky přepneme na přihlášení přes přesměrování v témže okně.
      if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        try {
          await signInWithRedirect(auth, googleAuthProvider);
          return;
        } catch (redirectErr) {
          const msg = mapAuthError(redirectErr);
          if (msg) setError(msg);
          return;
        }
      }

      const msg = mapAuthError(err);
      if (msg) setError(msg);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
  }, []);

  return {
    user,
    isLoading,
    error,
    isFirebaseReady,
    signInWithGoogle,
    signOut: handleSignOut,
  };
}
