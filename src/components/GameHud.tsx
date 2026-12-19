import { Clock, Compass, Infinity as InfinityIcon, MapPin, Trophy, Zap } from 'lucide-react';
import type { GameMode, RegionConfig } from '../types/game';
import { formatScore } from '../utils/geo';
import { AppVersionBadge } from './AppVersionBadge';

interface GameHudProps {
  region: RegionConfig;
  gameMode: GameMode;
  currentRound: number;
  totalRounds: number;
  totalScore: number;
  timeLeftSeconds: number | null;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Neprůhledný HUD panel pevně ukotvený v levém horním rohu.
 * Kromě zobrazení průběhu hry a časovače záměrně zakrývá informační box s adresou,
 * který Google Street View Embed vykresluje v levém horním rohu iframe,
 * a blokuje proklik do Google Maps.
 */
export function GameHud({
  region,
  gameMode,
  currentRound,
  totalRounds,
  totalScore,
  timeLeftSeconds,
}: GameHudProps) {
  const isLowTime = timeLeftSeconds !== null && timeLeftSeconds <= 10 && timeLeftSeconds > 5;
  const isCriticalTime = timeLeftSeconds !== null && timeLeftSeconds <= 5;

  return (
    <header className="fixed top-0 left-0 z-30 w-[360px] sm:w-[400px] min-h-[116px] bg-slate-950 border-r border-b border-slate-800/95 rounded-br-2xl shadow-2xl px-5 py-4 pointer-events-auto select-none">
      {/* Horní řádek: Název hry + aktivní region */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-extrabold tracking-tight text-white leading-tight">
              Mapy<span className="text-emerald-400">Guess</span>
            </span>
            <AppVersionBadge className="mt-0.5" />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {gameMode === 'speed' && (
            <span
              title="Mód Rychlík – potvrď tip co nejrychleji pro časový bonus"
              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300"
            >
              <Zap className="w-3 h-3" />
              Rychlík
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700/80 text-slate-200">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            {region.shortName}
          </span>
        </div>
      </div>

      {/* Spodní řádek: Číslo kola + Časovač + Průběžné skóre */}
      <div className="mt-3.5 pt-3 border-t border-slate-800/80 grid grid-cols-3 items-center gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Kolo</p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="font-mono text-base font-bold text-white tabular-nums">
              {currentRound}/{totalRounds}
            </span>
            <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: totalRounds }, (_, index) => {
                const roundNum = index + 1;
                const isDone = roundNum < currentRound;
                const isCurrent = roundNum === currentRound;

                return (
                  <span
                    key={roundNum}
                    className={`h-1.5 rounded-full transition-all ${
                      isCurrent
                        ? 'w-3.5 bg-emerald-400'
                        : isDone
                          ? 'w-1.5 bg-emerald-600'
                          : 'w-1.5 bg-slate-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Odpočet času */}
        <div className="text-center">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Čas</p>
          {timeLeftSeconds === null ? (
            <div className="inline-flex items-center justify-center gap-1 mt-0.5 text-slate-300">
              <InfinityIcon className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-semibold">Volný</span>
            </div>
          ) : (
            <div
              className={`inline-flex items-center justify-center gap-1.5 mt-0.5 font-mono text-base font-bold tabular-nums ${
                isCriticalTime
                  ? 'text-rose-400 animate-pulse'
                  : isLowTime
                    ? 'text-amber-400'
                    : 'text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatTimer(timeLeftSeconds)}
            </div>
          )}
        </div>

        {/* Skóre */}
        <div className="text-right">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Skóre</p>
          <div className="inline-flex items-center justify-end gap-1.5 mt-0.5">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="font-mono text-base font-bold text-white tabular-nums">
              {formatScore(totalScore)}
            </span>
            <span className="text-xs text-slate-400 font-medium">b.</span>
          </div>
        </div>
      </div>
    </header>
  );
}
