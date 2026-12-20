import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FastForward,
  Loader2,
  Presentation,
  Users,
  Zap,
} from 'lucide-react';
import type { GameLocation } from '../../types/game';
import type { MultiplayerRoom, PlayerRoundGuess, RoomPlayer } from '../../types/multiplayer';
import { getPlayerInitials } from '../../utils/roomCode';
import { StreetViewCanvas } from '../StreetViewCanvas';

interface MultiplayerModeratorViewProps {
  room: MultiplayerRoom;
  location: GameLocation;
  googleMapsApiKey: string;
  players: RoomPlayer[];
  currentRoundGuesses: PlayerRoundGuess[];
  confirmedCount: number;
  timeLeftSeconds: number | null;
  onForceEndRound: () => Promise<void>;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function MultiplayerModeratorView({
  room,
  location,
  googleMapsApiKey,
  players,
  currentRoundGuesses,
  confirmedCount,
  timeLeftSeconds,
  onForceEndRound,
}: MultiplayerModeratorViewProps) {
  const [isEnding, setIsEnding] = useState(false);

  const confirmedUids = new Set(
    currentRoundGuesses.filter((g) => g.confirmed).map((g) => g.uid),
  );

  const handleForceEnd = async () => {
    setIsEnding(true);
    try {
      await onForceEndRound();
    } finally {
      setIsEnding(false);
    }
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Živé 360° Street View na pozadí (vhodné i na projektor ve třídě) */}
      <StreetViewCanvas location={location} apiKey={googleMapsApiKey} />

      {/* Neprůhledný moderátorský HUD vlevo nahoře (zakrývá adresu Googlu) */}
      <header className="fixed top-0 left-0 z-30 w-[365px] sm:w-[410px] min-h-[116px] bg-slate-950 border-r border-b border-slate-800 rounded-br-2xl shadow-2xl px-5 py-4 select-none">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
              <Presentation className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-white leading-tight">
                Moderátor • <span className="font-mono text-sky-300">{room.code}</span>
              </p>
              <p className="text-[11px] text-slate-400">Hra #{room.gameNumber}</p>
            </div>
          </div>

          {room.settings.gameMode === 'speed' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[11px] font-bold text-amber-300">
              <Zap className="w-3 h-3" />
              Rychlík
            </span>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-800 grid grid-cols-3 gap-2 items-center">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Kolo</p>
            <p className="font-mono text-base font-bold text-white">
              {room.currentRoundIndex + 1}/{room.roundLocations.length}
            </p>
          </div>

          <div className="text-center">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Zbývá</p>
            <p
              className={`font-mono text-base font-bold inline-flex items-center gap-1 ${
                timeLeftSeconds !== null && timeLeftSeconds <= 5
                  ? 'text-rose-400 animate-pulse'
                  : 'text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              {timeLeftSeconds !== null ? formatTimer(timeLeftSeconds) : '—'}
            </p>
          </div>

          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Potvrdilo</p>
            <p className="font-mono text-base font-bold text-emerald-400">
              {confirmedCount}/{players.length}
            </p>
          </div>
        </div>
      </header>

      {/* Pravý spodní panel se živým stavem všech hráčů + nouzové ukončení kola */}
      <aside className="fixed bottom-4 right-4 z-30 w-[min(92vw,360px)] max-h-[65vh] rounded-2xl border border-slate-700/90 bg-slate-950/95 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white inline-flex items-center gap-1.5">
            <Users className="w-4 h-4 text-sky-400" />
            Stav hráčů ({confirmedCount}/{players.length})
          </span>
          <span className="text-[11px] text-slate-400">Místnost {room.code}</span>
        </div>

        <div className="p-3 space-y-1.5 overflow-y-auto flex-1">
          {players.map((player) => {
            const isDone = confirmedUids.has(player.uid);
            return (
              <div
                key={player.uid}
                className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                  isDone
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-800 bg-slate-900/80 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: player.color }}
                    className="w-6 h-6 rounded-full text-slate-950 font-extrabold text-[10px] flex items-center justify-center shrink-0"
                  >
                    {getPlayerInitials(player.nickname)}
                  </span>
                  <span className="font-semibold truncate">{player.nickname}</span>
                </div>

                {isDone ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Hotovo
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500 shrink-0">Tipuje…</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-3 border-t border-slate-800 bg-slate-900/90">
          <button
            type="button"
            disabled={isEnding}
            onClick={() => void handleForceEnd()}
            className="w-full py-2.5 px-4 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 text-amber-200 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isEnding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FastForward className="w-4 h-4" />
            )}
            Ukončit kolo hned
          </button>
        </div>
      </aside>
    </main>
  );
}
