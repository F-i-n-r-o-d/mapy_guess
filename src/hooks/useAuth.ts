import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirebaseAuth, googleAuthProvider, isFirebaseConfigured } from '../lib/firebase';

function mapAuthError(err: unknown): string | null {
  const code = (err as { code?: string })?.code;
  if (code === 'auth/popup-closed-by-user') return null;
  if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
    return 'Prohlížeč (nebo rozšíření) zablokoval vyskakovací okno Google. Použij prosím přihlášení e-mailem a heslem výše.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Nesprávný e-mail nebo heslo.';
  }
  if (code === 'auth/invalid-email') {
    return 'Zadej platnou e-mailovou adresu.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Příliš mnoho pokusů o přihlášení. Zkus to prosím za chvíli znovu.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Tato metoda přihlášení zatím není zapnutá ve Firebase Console (Authentication → Sign-in method).';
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
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setError('Firebase není nakonfigurován.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = mapAuthError(err);
      if (msg) setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setError('Firebase není nakonfigurován.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = mapAuthError(err);
      if (msg) setError(msg);
    } finally {
      setIsSubmitting(false);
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
    isSubmitting,
    error,
    isFirebaseReady,
    signInWithEmail,
    signInWithGoogle,
    signOut: handleSignOut,
  };
}
