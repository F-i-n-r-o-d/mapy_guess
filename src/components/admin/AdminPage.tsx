import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Database,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { env } from '../../config/env';
import { useAuth } from '../../hooks/useAuth';
import { fetchAllLocationsAdmin, fetchTagsAdmin } from '../../services/adminRepository';
import type { GameLocation, LocationStatus, LocationTag } from '../../types/game';
import { AppVersionBadge } from '../AppVersionBadge';
import { CuratorWorkspace } from './CuratorWorkspace';
import { LocationsManager } from './LocationsManager';

interface AdminPageProps {
  onBackToGame: () => void;
}

type AdminTab = 'curator' | 'locations';

export function AdminPage({ onBackToGame }: AdminPageProps) {
  const {
    user,
    isLoading: isAuthLoading,
    isSubmitting,
    error: authError,
    isFirebaseReady,
    signInWithEmail,
    signInWithGoogle,
    signOut,
  } = useAuth();

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('curator');
  const [locations, setLocations] = useState<GameLocation[]>([]);
  const [tags, setTags] = useState<LocationTag[]>([]);
  const [editingLocation, setEditingLocation] = useState<GameLocation | null>(null);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setIsDataLoading(true);
    setPermissionDenied(false);
    setLoadError(null);

    try {
      const [loadedLocations, loadedTags] = await Promise.all([
        fetchAllLocationsAdmin(),
        fetchTagsAdmin(),
      ]);
      setLocations(loadedLocations);
      setTags(loadedTags);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'permission-denied') {
        setPermissionDenied(true);
      } else {
        setLoadError(
          error instanceof Error ? error.message : 'Nepodařilo se načíst administrátorská data.',
        );
      }
    } finally {
      setIsDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadAdminData();
    } else {
      setLocations([]);
      setPermissionDenied(false);
    }
  }, [user, loadAdminData]);

  const handleEmailSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!emailInput.trim() || !passwordInput) return;
    void signInWithEmail(emailInput, passwordInput);
  };

  const handleSavedLocation = (saved: GameLocation) => {
    setLocations((prev) => {
      const exists = prev.some((item) => item.id === saved.id);
      if (exists) {
        return prev.map((item) => (item.id === saved.id ? saved : item));
      }
      return [saved, ...prev];
    });
  };

  const handleStatusChanged = (id: string, status: LocationStatus) => {
    setLocations((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const handleDeleted = (id: string) => {
    setLocations((prev) => prev.filter((item) => item.id !== id));
    if (editingLocation?.id === id) setEditingLocation(null);
  };

  const handleTagCreated = (tag: LocationTag) => {
    setTags((prev) => [...prev, tag].sort((a, b) => a.label.localeCompare(b.label, 'cs')));
  };

  const handleEditLocation = (location: GameLocation) => {
    setEditingLocation(location);
    setActiveTab('curator');
  };

  // 1. Firebase není nakonfigurován
  if (!isFirebaseReady) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-3 text-amber-400">
            <AlertTriangle className="w-6 h-6" />
            <h1 className="text-lg font-bold text-white">Firebase není připojen</h1>
          </div>
          <p className="text-sm text-slate-400">
            Kurátorský mód vyžaduje nastavené proměnné{' '}
            <code className="font-mono text-emerald-400">VITE_FIREBASE_*</code>.
          </p>
          <button
            type="button"
            onClick={onBackToGame}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Zpět do hry
          </button>
        </div>
      </div>
    );
  }

  // 2. Kontrola přihlášení
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        <span className="text-sm font-medium">Ověřuji přihlášení…</span>
      </div>
    );
  }

  // 3. Nepřihlášený uživatel -> E-mail + heslo (funguje všude bez popupů) i Google
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-white">Kurátorský mód</h1>
                <p className="text-xs text-slate-400">MapyGuess Administrace</p>
              </div>
            </div>
            <AppVersionBadge />
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            Přihlas se svým administrátorským účtem. Zápis do databáze lokací a tagů je chráněn
            pravidly přímo na serveru Firebase.
          </p>

          {authError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 leading-relaxed">
              {authError}
            </div>
          )}

          {/* Přihlášení e-mailem a heslem (0 popupů, 0 third-party cookies) */}
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">E-mail</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="admin@email.cz"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Heslo</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Mail className="w-4 h-4" />
              )}
              Přihlásit se e-mailem
            </button>
          </form>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-800" />
            <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-slate-500">
              nebo
            </span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={signInWithGoogle}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 disabled:opacity-50 text-slate-200 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Přihlásit se přes Google (popup)
            </button>

            <button
              type="button"
              onClick={onBackToGame}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-800 text-slate-400 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Zpět do hry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Přihlášený uživatel – horní lišta + obsah / kontrola oprávnění z Firestore
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToGame}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Zpět do hry
            </button>

            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-emerald-400" />
              <span className="font-extrabold text-sm sm:text-base text-white">
                Mapy<span className="text-emerald-400">Guess</span>{' '}
                <span className="text-slate-400 font-semibold">/ Kurátor</span>
              </span>
              <AppVersionBadge className="hidden sm:inline-flex" />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 hidden md:inline">{user.email}</span>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Odhlásit
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-5">
        {permissionDenied ? (
          <div className="max-w-xl mx-auto rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-rose-400">
              <ShieldAlert className="w-6 h-6" />
              <h2 className="text-lg font-bold text-white">Nemáš administrátorská oprávnění</h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Přihlášený účet <code className="font-mono text-rose-300">{user.email}</code> (UID:{' '}
              <code className="font-mono text-amber-300">{user.uid}</code>) není povolen v
              bezpečnostních pravidlech Firestore (<code className="font-mono">firestore.rules</code>).
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Ve Firebase Console (Firestore → Rules) vlož do funkce{' '}
              <code className="font-mono text-slate-200">isAdmin()</code> toto pravidlo a klikni na
              Publish:
            </p>
            <pre className="rounded-xl bg-slate-950 border border-slate-800 p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto">
              {`request.auth != null && request.auth.uid == '${user.uid}'`}
            </pre>
            <button
              type="button"
              onClick={loadAdminData}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Zkusit načíst znovu
            </button>
          </div>
        ) : isDataLoading ? (
          <div className="py-16 flex items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <span className="text-sm">Načítám lokace a tagy z Firestore…</span>
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
            {loadError}
          </div>
        ) : (
          <>
            {/* Přepínač záložek */}
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('curator')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  activeTab === 'curator'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
                }`}
              >
                <PlusCircle className="w-4 h-4" />
                {editingLocation ? 'Editor lokace (úprava)' : 'Kurátor (přidat lokaci)'}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('locations')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  activeTab === 'locations'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
                }`}
              >
                <Database className="w-4 h-4" />
                Databáze lokací ({locations.length})
              </button>
            </div>

            {activeTab === 'curator' ? (
              <CuratorWorkspace
                mapyApiKey={env.mapyApiKey}
                googleMapsApiKey={env.googleMapsApiKey}
                availableTags={tags}
                editingLocation={editingLocation}
                onCancelEdit={() => setEditingLocation(null)}
                onSavedLocation={handleSavedLocation}
                onTagCreated={handleTagCreated}
              />
            ) : (
              <LocationsManager
                locations={locations}
                onEditLocation={handleEditLocation}
                onStatusChanged={handleStatusChanged}
                onDeleted={handleDeleted}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
