import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth, googleAuthProvider, isFirebaseConfigured } from '../lib/firebase';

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
      if (code === 'auth/popup-closed-by-user') return;
      if (code === 'auth/operation-not-allowed') {
        setError('Přihlášení přes Google zatím není zapnuté ve Firebase Console (Authentication → Sign-in method → Google).');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setError('Tato doména není povolená ve Firebase Console (Authentication → Settings → Authorized domains).');
        return;
      }
      setError(err instanceof Error ? err.message : 'Přihlášení se nezdařilo.');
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
