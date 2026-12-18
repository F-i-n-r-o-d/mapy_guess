import { env } from '../config/env';

/**
 * Příprava konfigurace pro budoucí napojení Firebase (Fáze 2+:
 * ukládání skóre, autentizace hráčů, žebříčky a vlastní sady lokací).
 *
 * V Fázi 1 zatím balíček `firebase` neinstalujeme, aby zůstal bundle lehký.
 * Až budeme Firebase zapojovat:
 *   1. `pnpm add firebase`
 *   2. Doplnit proměnné `VITE_FIREBASE_*` do `.env.local` a Vercelu
 *   3. Odkomentovat a exportovat `app`, `db` (Firestore) a `auth`.
 */
export const firebaseConfig = {
  apiKey: env.firebase.apiKey,
  authDomain: env.firebase.authDomain,
  projectId: env.firebase.projectId,
  storageBucket: env.firebase.storageBucket,
  messagingSenderId: env.firebase.messagingSenderId,
  appId: env.firebase.appId,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}
