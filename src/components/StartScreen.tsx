import { Clock, Compass, MapPin, Navigation, Play, Trophy } from 'lucide-react';
import { ROUNDS_PER_GAME, TIME_LIMIT_OPTIONS } from '../config/regions';
import type { RegionConfig, TimeLimitSeconds } from '../types/game';
import { formatScore } from '../utils/geo';
import { AppVersionBadge } from './AppVersionBadge';

interface StartScreenProps {
  region: RegionConfig;
  selectedTimeLimit: TimeLimitSeconds;
  onSelectTimeLimit: (limit: TimeLimitSeconds) => void;
  onStartGame: () => void;
}

export function StartScreen({
  region,
  selectedTimeLimit,
  onSelectTimeLimit,
  onStartGame,
}: StartScreenProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Jemná atmosféra na pozadí */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.16),_transparent_55%),radial-gradient(circle_at_bottom_right,_rgba(14,165,233,0.12),_transparent_45%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl rounded-3xl border border-slate-800/90 bg-slate-900/90 backdrop-blur-xl shadow-2xl overflow-hidden">
        {/* Hlavička */}
        <div className="px-6 sm:px-8 pt-8 pb-6 border-b border-slate-800/80 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shadow-inner">
                <Compass className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <h1 className="text-2xl font-extrabold tracking-tight text-white">
                    Mapy<span className="text-emerald-400">Guess</span>
                  </h1>
                  <AppVersionBadge />
                </div>
                <p className="text-xs text-slate-400">Street View + Mapy.com</p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-950 border border-slate-700/80 text-slate-200">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              {region.name}
            </span>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            Ocitneš se na české silnici v 360° Google Street View. Rozhlédni se, projeď kousek po
            silnici pro indicie a co nejpřesněji označ svou polohu v mapě Mapy.com.
          </p>

          {/* Rychlý přehled parametrů hry */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center gap-2.5">
              <Navigation className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Počet kol</p>
                <p className="font-mono text-sm font-bold text-white">{ROUNDS_PER_GAME} lokací</p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center gap-2.5">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Maximum</p>
                <p className="font-mono text-sm font-bold text-white">
                  {formatScore(ROUNDS_PER_GAME * region.maxScore)} b.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Nastavení časového limitu + start */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                Časový limit na kolo
              </label>
              <span className="text-xs text-slate-500">
                Po vypršení se započítá aktuální špendlík
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {TIME_LIMIT_OPTIONS.map((option) => {
                const isSelected = option.value === selectedTimeLimit;

                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => onSelectTimeLimit(option.value)}
                    className={`rounded-xl border px-3 py-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-500/15 text-white shadow-lg shadow-emerald-500/10'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <p
                      className={`font-mono text-sm font-bold ${
                        isSelected ? 'text-emerald-300' : 'text-white'
                      }`}
                    >
                      {option.label}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{option.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="w-full py-3.5 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-extrabold text-base tracking-wide inline-flex items-center justify-center gap-2.5 shadow-xl shadow-emerald-500/20 transition-all cursor-pointer"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            Spustit hru
          </button>
        </div>
      </div>
    </div>
  );
}
