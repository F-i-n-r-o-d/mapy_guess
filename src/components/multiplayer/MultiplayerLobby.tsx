import { useState } from 'react';
import {
  Check,
  Clock,
  Compass,
  Copy,
  Crown,
  Link2,
  Loader2,
  LogOut,
  Navigation,
  Play,
  Presentation,
  UserX,
  Users,
  Zap,
} from 'lucide-react';
import type { MultiplayerRoom, RoomPlayer } from '../../types/multiplayer';
import { getPlayerInitials } from '../../utils/roomCode';

interface MultiplayerLobbyProps {
  room: MultiplayerRoom;
  players: RoomPlayer[];
  myUid: string | null;
  isHost: boolean;
  onStartGame: () => Promise<void>;
  onKickPlayer: (uid: string) => Promise<void>;
  onLeaveRoom: () => void;
}

export function MultiplayerLobby({
  room,
  players,
  myUid,
  isHost,
  onStartGame,
  onKickPlayer,
  onLeaveRoom,
}: MultiplayerLobbyProps) {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const shareUrl = `${window.location.origin}/room/${room.code}`;

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // fallback ignorujeme
    }
  };

  const handleStart = async () => {
    setIsStarting(true);
    try {
      await onStartGame();
    } finally {
      setIsStarting(false);
    }
  };

  const canStart = players.length >= 1 && !isStarting;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-3xl rounded-3xl border border-slate-800 bg-slate-900/95 shadow-2xl overflow-hidden">
        {/* Horní blok s kódem a sdílením */}
        <div className="p-6 sm:p-8 border-b border-slate-800 bg-gradient-to-br from-sky-500/15 via-slate-900 to-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <Compass className="w-4 h-4" />
              Předsálí místnosti • Hra #{room.gameNumber}
            </div>
            <h1 className="text-2xl font-extrabold text-white">Čekání na hráče</h1>
            <div className="flex items-center gap-2 flex-wrap pt-1 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-950 border border-slate-800 px-2.5 py-1">
                {room.settings.gameMode === 'speed' ? (
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Compass className="w-3.5 h-3.5 text-emerald-400" />
                )}
                {room.settings.gameMode === 'speed' ? 'Rychlík' : 'Klasik'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-950 border border-slate-800 px-2.5 py-1 font-mono">
                <Navigation className="w-3.5 h-3.5 text-sky-400" />
                {room.roundLocations.length} kol
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-950 border border-slate-800 px-2.5 py-1 font-mono">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                {room.settings.timeLimitSeconds} s / kolo
              </span>
              {room.hostIsModeratorOnly && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-2.5 py-1">
                  <Presentation className="w-3.5 h-3.5" />
                  Host = Moderátor
                </span>
              )}
            </div>
          </div>

          {/* Kód místnosti + tlačítka kopírování */}
          <div className="rounded-2xl border border-sky-500/35 bg-slate-950/90 p-4 text-center space-y-2.5 shrink-0 min-w-[230px]">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Kód místnosti
            </p>
            <p className="font-mono text-4xl font-black tracking-[0.28em] text-sky-300 pl-[0.28em] select-all">
              {room.code}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void copyText(room.code, 'code')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                {copiedType === 'code' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-sky-400" />
                )}
                {copiedType === 'code' ? 'Zkopírováno' : 'Kód'}
              </button>

              <button
                type="button"
                onClick={() => void copyText(shareUrl, 'link')}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1.5 text-xs font-semibold text-sky-200 cursor-pointer"
              >
                {copiedType === 'link' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                {copiedType === 'link' ? 'Odkaz zkopírován' : 'Kopírovat odkaz'}
              </button>
            </div>
          </div>
        </div>

        {/* Seznam připojených hráčů */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-400" />
                Připojení hráči ({players.length} / {room.maxPlayers})
              </h2>
              {isHost && (
                <span className="text-[11px] text-slate-500">
                  Křížkem můžeš odebrat nevhodný nick
                </span>
              )}
            </div>

            {players.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/50 p-8 text-center text-sm text-slate-400">
                Zatím se nepřipojil žádný hráč. Nasdílej kód{' '}
                <strong className="font-mono text-sky-300">{room.code}</strong> nebo odkaz výše!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {players.map((player) => {
                  const isMe = player.uid === myUid;
                  return (
                    <div
                      key={player.uid}
                      className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 ${
                        isMe
                          ? 'border-sky-500/45 bg-sky-500/10'
                          : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{ backgroundColor: player.color }}
                          className="w-7 h-7 rounded-full text-slate-950 font-extrabold text-[11px] flex items-center justify-center shrink-0"
                        >
                          {getPlayerInitials(player.nickname)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate flex items-center gap-1">
                            {player.nickname}
                            {player.isHost && (
                              <Crown
                                className="w-3.5 h-3.5 text-amber-400 shrink-0"
                                aria-label="Host"
                              />
                            )}
                          </p>
                          {isMe && <p className="text-[10px] text-sky-300">Ty</p>}
                        </div>
                      </div>

                      {isHost && player.uid !== myUid && (
                        <button
                          type="button"
                          onClick={() => void onKickPlayer(player.uid)}
                          title={`Odebrat hráče ${player.nickname}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
                        >
                          <UserX className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Spodní akce */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 hover:bg-slate-800 px-4 py-3 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Opustit místnost
            </button>

            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={() => void handleStart()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-extrabold text-sm px-7 py-3 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
              >
                {isStarting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 fill-slate-950" />
                )}
                {players.length === 0
                  ? 'Čeká se na alespoň 1 hráče'
                  : `Spustit hru (${players.length} ${players.length === 1 ? 'hráč' : players.length <= 4 ? 'hráči' : 'hráčů'})`}
              </button>
            ) : (
              <div className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-5 py-3 text-xs font-semibold text-sky-200">
                <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                Čeká se, až zakladatel místnosti hru odstartuje…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
