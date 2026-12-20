import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Compass,
  LogIn,
  MapPin,
  PlusCircle,
  Shield,
  User,
  Users,
} from 'lucide-react';
import { isFirebaseConfigured } from '../lib/firebase';
import type { RegionConfig } from '../types/game';
import { normalizeRoomCode, ROOM_CODE_LENGTH } from '../utils/roomCode';
import { AppVersionBadge } from './AppVersionBadge';

interface ModeSelectionScreenProps {
  region: RegionConfig;
  onSelectSingleplayer: () => void;
  onSelectHostMultiplayer: () => void;
  onSelectJoinMultiplayer: (prefillCode?: string) => void;
  onOpenAdmin: () => void;
}

export function ModeSelectionScreen({
  region,
  onSelectSingleplayer,
  onSelectHostMultiplayer,
  onSelectJoinMultiplayer,
  onOpenAdmin,
}: ModeSelectionScreenProps) {
  const [quickCode, setQuickCode] = useState('');
  const firebaseReady = isFirebaseConfigured();

  const handleQuickJoinSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = normalizeRoomCode(quickCode);
    onSelectJoinMultiplayer(cleaned || undefined);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.16),_transparent_55%),radial-gradient(circle_at_bottom_right,_rgba(14,165,233,0.14),_transparent_45%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl rounded-3xl border border-slate-800/90 bg-slate-900/90 backdrop-blur-xl shadow-2xl overflow-hidden">
        {/* Hlavička */}
        <div className="px-6 sm:px-8 pt-8 pb-6 border-b border-slate-800/80 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shadow-inner">
              <Compass className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  Mapy<span className="text-emerald-400">Guess</span>
                </h1>
                <AppVersionBadge />
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                Poznej Česko ze Street View na turistické mapě Mapy.com
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-950 border border-slate-700/80 text-slate-200">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            {region.name}
          </span>
        </div>

        {/* Hlavní volba: Singleplayer vs. Multiplayer */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {/* Karta Singleplayer */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-6 flex flex-col justify-between gap-5 hover:border-emerald-500/40 transition-colors">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                  <User className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-white">Singleplayer</h2>
                  <p className="text-sm text-slate-400 mt-1 leading-relaxed">
                    Hraj vlastním tempem – vyber si mód Klasik nebo Rychlík, délku hry, časový
                    limit (včetně hry bez limitu) a{'\u00A0'}libovolné filtry krajů či tagů.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onSelectSingleplayer}
                className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
              >
                Hrát sólo
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            {/* Karta Multiplayer */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-6 flex flex-col justify-between gap-5 hover:border-sky-500/40 transition-colors">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300">
                    Až 20 hráčů
                  </span>
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-white">Multiplayer</h2>
                  <p className="text-sm text-slate-400 mt-1 leading-relaxed">
                    Založ místnost a{'\u00A0'}pozvi kamarády nebo celou třídu. Společný odpočet,
                    sdílená mapa výsledků i{'\u00A0'}režim učitele-moderátora.
                  </p>
                </div>
              </div>

              {!firebaseReady ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
                  Pro multiplayer je potřeba napojený Firebase (`VITE_FIREBASE_*`).
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Připojení kódem nad hlavním tlačítkem, aby obě výrazná CTA tlačítka lícovala v řadě */}
                  <form onSubmit={handleQuickJoinSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={quickCode}
                      onChange={(e) => setQuickCode(normalizeRoomCode(e.target.value))}
                      maxLength={ROOM_CODE_LENGTH}
                      placeholder="Kód (např. A7K4)"
                      className="flex-1 min-w-0 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-2 font-mono text-sm font-bold tracking-widest uppercase text-white placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-sans placeholder:font-normal focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer shrink-0"
                    >
                      <LogIn className="w-3.5 h-3.5 text-sky-400" />
                      Připojit se
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={onSelectHostMultiplayer}
                    className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 transition-all cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4 stroke-[2.5]" />
                    Založit místnost (Host)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Patička s odkazem na kurátorský mód */}
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
            >
              <Shield className="w-3 h-3" />
              Kurátorský mód (/admin)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
