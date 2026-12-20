import { Fragment, useEffect, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import {
  Award,
  Loader2,
  LogOut,
  Navigation,
  RotateCcw,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { GameLocation, RegionConfig } from '../../types/game';
import type { LeaderboardRow, MultiplayerRoom, PlayerRoundGuess } from '../../types/multiplayer';
import { formatDistance, formatScore } from '../../utils/geo';
import { guessMarkerIcon, targetMarkerIcon } from '../../utils/mapIcons';
import { getPlayerInitials } from '../../utils/roomCode';
import { MapyLogoBadge, MapyTileLayer } from '../MapyTileLayer';

interface MultiplayerSummaryProps {
  apiKey: string;
  region: RegionConfig;
  room: MultiplayerRoom;
  leaderboard: LeaderboardRow[];
  myGuesses: PlayerRoundGuess[];
  myUid: string | null;
  maxPossibleScore: number;
  isHost: boolean;
  onStartNewGame: (startImmediately: boolean) => Promise<void>;
  onLeaveRoom: () => void;
}

function FitSummaryMap({
  locations,
  myGuesses,
  region,
}: {
  locations: GameLocation[];
  myGuesses: PlayerRoundGuess[];
  region: RegionConfig;
}) {
  const map = useMap();

  useEffect(() => {
    const points: [number, number][] = locations.map((l) => [l.lat, l.lng]);
    for (const g of myGuesses) {
      if (g.guess) points.push([g.guess.lat, g.guess.lng]);
    }

    map.invalidateSize({ animate: false });
    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 10 });
    } else {
      map.setView([region.center.lat, region.center.lng], region.defaultZoom);
    }
  }, [map, locations, myGuesses, region]);

  return null;
}

export function MultiplayerSummary({
  apiKey,
  region,
  room,
  leaderboard,
  myGuesses,
  myUid,
  maxPossibleScore,
  isHost,
  onStartNewGame,
  onLeaveRoom,
}: MultiplayerSummaryProps) {
  const [busyAction, setBusyAction] = useState<'instant' | 'lobby' | null>(null);
  const isSpeedMode = room.settings.gameMode === 'speed';
  const winner = leaderboard[0] ?? null;

  const handleHostAction = async (startImmediately: boolean) => {
    setBusyAction(startImmediately ? 'instant' : 'lobby');
    try {
      await onStartNewGame(startImmediately);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl rounded-3xl border border-slate-800 bg-slate-900/95 shadow-2xl overflow-hidden">
        {/* Hlavička s vítězem */}
        <div className="p-6 sm:p-8 border-b border-slate-800 bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <Award className="w-4 h-4" />
              Konec hry #{room.gameNumber} • Místnost {room.code} •{' '}
              {isSpeedMode ? 'Rychlík' : 'Klasik'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Konečné pořadí</h1>
            <p className="text-sm text-slate-400">
              Odehráno {room.roundLocations.length} kol • Maximum {formatScore(maxPossibleScore)} b.
            </p>
          </div>

          {winner && (
            <div className="rounded-2xl border border-amber-500/35 bg-slate-950/90 px-5 py-4 flex items-center gap-3.5 shrink-0">
              <div
                style={{ backgroundColor: winner.color }}
                className="w-11 h-11 rounded-full text-slate-950 font-black text-sm flex items-center justify-center shrink-0"
              >
                {getPlayerInitials(winner.nickname)}
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-amber-400 font-bold flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" />
                  Vítěz hry
                </p>
                <p className="text-lg font-extrabold text-white leading-tight">{winner.nickname}</p>
                <p className="font-mono text-sm font-bold text-emerald-400">
                  {formatScore(winner.totalScore)} b.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Přehledová mapa odehraných lokací (+ vlastních tipů) */}
        <div className="relative h-[240px] sm:h-[290px] w-full border-b border-slate-800">
          <MapContainer
            center={[region.center.lat, region.center.lng]}
            zoom={region.defaultZoom}
            minZoom={region.minZoom}
            maxZoom={region.maxZoom}
            className="w-full h-full"
          >
            <MapyTileLayer apiKey={apiKey} />
            <FitSummaryMap
              locations={room.roundLocations}
              myGuesses={myGuesses}
              region={region}
            />

            {room.roundLocations.map((loc, idx) => {
              const myRoundGuess = myGuesses.find((g) => g.roundIndex === idx);
              return (
                <Fragment key={`${loc.id}-${idx}`}>
                  {myRoundGuess?.guess && (
                    <>
                      <Polyline
                        positions={[
                          [myRoundGuess.guess.lat, myRoundGuess.guess.lng],
                          [loc.lat, loc.lng],
                        ]}
                        pathOptions={{
                          color: '#38bdf8',
                          weight: 2.5,
                          dashArray: '6 6',
                          opacity: 0.9,
                        }}
                      />
                      <Marker
                        position={[myRoundGuess.guess.lat, myRoundGuess.guess.lng]}
                        icon={guessMarkerIcon}
                      >
                        <Tooltip direction="top">
                          Kolo {idx + 1}: Tvůj tip (
                          {myRoundGuess.distanceKm !== null
                            ? formatDistance(myRoundGuess.distanceKm)
                            : 'Bez tipu'}
                          )
                        </Tooltip>
                      </Marker>
                    </>
                  )}
                  <Marker position={[loc.lat, loc.lng]} icon={targetMarkerIcon}>
                    <Tooltip direction="top">
                      Kolo {idx + 1}: {loc.name}
                    </Tooltip>
                  </Marker>
                </Fragment>
              );
            })}
          </MapContainer>
          <MapyLogoBadge />
        </div>

        {/* Kompletní finální tabulka */}
        <div className="p-6 space-y-5">
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-3 pl-4 pr-2 w-12">#</th>
                  <th className="py-3 px-2">Hráč</th>
                  <th className="py-3 px-3 text-right text-emerald-300">Celkové skóre</th>
                  {isSpeedMode && (
                    <>
                      <th className="py-3 px-3 text-right">Za vzdálenost</th>
                      <th className="py-3 px-3 text-right text-amber-300">
                        <span className="inline-flex items-center gap-1">
                          <Zap className="w-3 h-3" />
                          Bonus za čas
                        </span>
                      </th>
                    </>
                  )}
                  <th className="py-3 pr-4 pl-3 text-right">
                    <span className="inline-flex items-center gap-1">
                      <Navigation className="w-3 h-3 text-sky-400" />
                      Prům. vzdálenost
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {leaderboard.map((row) => {
                  const isMe = row.uid === myUid;
                  return (
                    <tr key={row.uid} className={isMe ? 'bg-sky-500/10' : ''}>
                      <td className="py-3 pl-4 pr-2 font-mono font-extrabold text-slate-300">
                        {row.rank === 1
                          ? '🥇'
                          : row.rank === 2
                            ? '🥈'
                            : row.rank === 3
                              ? '🥉'
                              : `${row.rank}.`}
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            style={{ backgroundColor: row.color }}
                            className="w-7 h-7 rounded-full text-slate-950 font-extrabold text-[10px] flex items-center justify-center shrink-0"
                          >
                            {getPlayerInitials(row.nickname)}
                          </span>
                          <span className="font-bold text-white">{row.nickname}</span>
                          {isMe && (
                            <span className="text-[10px] rounded bg-sky-500/20 text-sky-300 px-1.5 py-0.5 font-semibold">
                              Ty
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-extrabold text-emerald-400 tabular-nums">
                        {formatScore(row.totalScore)} b.
                      </td>
                      {isSpeedMode && (
                        <>
                          <td className="py-3 px-3 text-right font-mono text-sky-300 tabular-nums">
                            {formatScore(row.totalDistanceScore)} b.
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-amber-300 tabular-nums">
                            +{formatScore(row.totalTimeBonus)} b.
                          </td>
                        </>
                      )}
                      <td className="py-3 pr-4 pl-3 text-right font-mono text-slate-300 tabular-nums">
                        {row.averageDistanceKm !== null
                          ? formatDistance(row.averageDistanceKm)
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Spodní akce */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-slate-300 font-semibold text-xs px-4 py-3 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Opustit místnost
            </button>

            {isHost ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleHostAction(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-semibold text-sm px-5 py-3 cursor-pointer"
                >
                  {busyAction === 'lobby' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Users className="w-4 h-4 text-sky-400" />
                  )}
                  Zpět do lobby místnosti
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleHostAction(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm px-6 py-3 shadow-lg shadow-emerald-500/20 cursor-pointer"
                >
                  {busyAction === 'instant' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                  )}
                  Nová hra v{'\u00A0'}místnosti ({room.settings.roundsCount} kol)
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs font-medium text-sky-200">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                Místnost zůstává aktivní – čeká se na další hru od hosta…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
