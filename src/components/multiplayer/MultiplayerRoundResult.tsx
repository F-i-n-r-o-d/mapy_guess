import { Fragment, useEffect, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { ArrowRight, Flag, Loader2, MapPin, Trophy, Zap } from 'lucide-react';
import type { GameLocation, RegionConfig } from '../../types/game';
import type { LeaderboardRow, MultiplayerRoom } from '../../types/multiplayer';
import { formatDistance, formatScore } from '../../utils/geo';
import { createPlayerMarkerIcon, targetMarkerIcon } from '../../utils/mapIcons';
import { getPlayerInitials } from '../../utils/roomCode';
import { MapyLogoBadge, MapyTileLayer } from '../MapyTileLayer';

interface MultiplayerRoundResultProps {
  apiKey: string;
  region: RegionConfig;
  room: MultiplayerRoom;
  location: GameLocation;
  leaderboard: LeaderboardRow[];
  myUid: string | null;
  isHost: boolean;
  onNextRound: () => Promise<void>;
}

function FitRoundPoints({
  location,
  leaderboard,
}: {
  location: GameLocation;
  leaderboard: LeaderboardRow[];
}) {
  const map = useMap();

  useEffect(() => {
    const points: [number, number][] = [[location.lat, location.lng]];
    for (const row of leaderboard) {
      if (row.currentRoundGuess?.guess) {
        points.push([row.currentRoundGuess.guess.lat, row.currentRoundGuess.guess.lng]);
      }
    }

    map.invalidateSize({ animate: false });

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), {
        padding: [48, 48],
        maxZoom: 12,
        animate: true,
      });
    } else {
      map.setView([location.lat, location.lng], 9, { animate: true });
    }
  }, [map, location, leaderboard]);

  return null;
}

export function MultiplayerRoundResult({
  apiKey,
  region,
  room,
  location,
  leaderboard,
  myUid,
  isHost,
  onNextRound,
}: MultiplayerRoundResultProps) {
  const [hoveredUid, setHoveredUid] = useState<string | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);

  const isSpeedMode = room.settings.gameMode === 'speed';
  const isLastRound = room.currentRoundIndex + 1 >= room.roundLocations.length;

  const handleNext = async () => {
    setIsAdvancing(true);
    try {
      await onNextRound();
    } finally {
      setIsAdvancing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/88 backdrop-blur-md p-3 sm:p-5">
      <div className="w-full max-w-5xl rounded-2xl border border-slate-700/90 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Horní mapa se skutečnou polohou a tipy všech hráčů */}
        <div className="relative h-[270px] sm:h-[360px] w-full shrink-0 border-b border-slate-800">
          <MapContainer
            center={[region.center.lat, region.center.lng]}
            zoom={region.defaultZoom}
            minZoom={region.minZoom}
            maxZoom={region.maxZoom}
            className="w-full h-full"
          >
            <MapyTileLayer apiKey={apiKey} />
            <FitRoundPoints location={location} leaderboard={leaderboard} />

            {/* Spojnice: vždy pro vlastního hráče + pro hráče, nad kterým je myš */}
            {leaderboard.map((row) => {
              const g = row.currentRoundGuess?.guess;
              if (!g) return null;

              const isSelf = row.uid === myUid;
              const isHighlighted = row.uid === hoveredUid;
              const showLine = isSelf || isHighlighted || leaderboard.length <= 5;

              return (
                <Fragment key={row.uid}>
                  {showLine && (
                    <Polyline
                      positions={[
                        [g.lat, g.lng],
                        [location.lat, location.lng],
                      ]}
                      pathOptions={{
                        color: row.color,
                        weight: isHighlighted ? 4 : isSelf ? 3 : 2,
                        dashArray: isHighlighted ? undefined : '6 6',
                        opacity: isHighlighted ? 1 : isSelf ? 0.9 : 0.45,
                      }}
                    />
                  )}
                  <Marker
                    position={[g.lat, g.lng]}
                    icon={createPlayerMarkerIcon(getPlayerInitials(row.nickname), row.color, {
                      isSelf,
                      isHighlighted,
                    })}
                    zIndexOffset={isHighlighted ? 500 : isSelf ? 300 : 100}
                    eventHandlers={{
                      mouseover: () => setHoveredUid(row.uid),
                      mouseout: () => setHoveredUid((prev) => (prev === row.uid ? null : prev)),
                    }}
                  >
                    <Tooltip direction="top">
                      <span className="font-semibold">{row.nickname}</span>
                      {row.currentRoundGuess?.distanceKm !== null &&
                        row.currentRoundGuess?.distanceKm !== undefined && (
                          <span> ({formatDistance(row.currentRoundGuess.distanceKm)})</span>
                        )}
                    </Tooltip>
                  </Marker>
                </Fragment>
              );
            })}

            {/* Skutečná poloha */}
            <Marker position={[location.lat, location.lng]} icon={targetMarkerIcon} zIndexOffset={600}>
              <Tooltip direction="top" permanent>
                <span className="font-semibold">{location.name}</span>
              </Tooltip>
            </Marker>
          </MapContainer>

          <MapyLogoBadge />

          <div className="absolute top-3 right-3 z-[400] rounded-xl bg-slate-950/90 border border-slate-800 px-3 py-1.5 text-[11px] text-slate-300 shadow-lg">
            Najeď myší na hráče v{'\u00A0'}tabulce pro zvýraznění jeho tipu na mapě
          </div>
        </div>

        {/* Hlavička lokace + průběžná tabulka seřazená podle CELKOVÉHO skóre */}
        <div className="p-4 sm:p-6 flex flex-col gap-4 min-h-0 flex-1 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Flag className="w-3.5 h-3.5 text-emerald-400" />
                Kolo {room.currentRoundIndex + 1} z{'\u00A0'}{room.roundLocations.length}
                <span className="text-slate-600">•</span>
                <span>Místnost {room.code}</span>
              </div>
              <h2 className="text-lg sm:text-2xl font-extrabold text-white mt-0.5">
                {location.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                {location.regionName}
                {location.districtName && (
                  <span className="text-slate-500">• okres {location.districtName}</span>
                )}
              </p>
            </div>
          </div>

          {/* Tabulka průběžného pořadí napříč koly */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 overflow-auto flex-1 min-h-0">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 z-10">
                <tr>
                  <th className="py-2.5 pl-3 pr-2 w-10">#</th>
                  <th className="py-2.5 px-2">Hráč</th>
                  <th className="py-2.5 px-3 text-right text-emerald-300">
                    <span className="inline-flex items-center gap-1">
                      <Trophy className="w-3 h-3 text-amber-400" />
                      Celkem
                    </span>
                  </th>
                  <th className="py-2.5 px-3 text-right">Vzdálenost</th>
                  {isSpeedMode ? (
                    <>
                      <th className="py-2.5 px-3 text-right">Za vzdál.</th>
                      <th className="py-2.5 px-3 text-right text-amber-300">
                        <span className="inline-flex items-center gap-1">
                          <Zap className="w-3 h-3" />
                          Čas &amp; bonus
                        </span>
                      </th>
                      <th className="py-2.5 pr-3 pl-2 text-right">Kolo celkem</th>
                    </>
                  ) : (
                    <th className="py-2.5 pr-3 pl-2 text-right">Body za kolo</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {leaderboard.map((row) => {
                  const isMe = row.uid === myUid;
                  const isHovered = row.uid === hoveredUid;
                  const roundGuess = row.currentRoundGuess;

                  return (
                    <tr
                      key={row.uid}
                      onMouseEnter={() => setHoveredUid(row.uid)}
                      onMouseLeave={() => setHoveredUid((prev) => (prev === row.uid ? null : prev))}
                      className={`transition-colors ${
                        isHovered
                          ? 'bg-slate-800/75'
                          : isMe
                            ? 'bg-sky-500/10'
                            : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 pl-3 pr-2 font-mono font-bold text-slate-400">
                        {row.rank}.
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            style={{ backgroundColor: row.color }}
                            className="w-6 h-6 rounded-full text-slate-950 font-extrabold text-[10px] flex items-center justify-center shrink-0"
                          >
                            {getPlayerInitials(row.nickname)}
                          </span>
                          <span className="font-semibold text-white truncate">
                            {row.nickname}
                          </span>
                          {isMe && (
                            <span className="text-[10px] rounded bg-sky-500/20 text-sky-300 px-1.5 py-0.5 font-semibold shrink-0">
                              Ty
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-400 tabular-nums">
                        {formatScore(row.totalScore)} b.
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-300 tabular-nums">
                        {roundGuess && roundGuess.distanceKm !== null
                          ? formatDistance(roundGuess.distanceKm)
                          : 'Bez tipu'}
                      </td>

                      {isSpeedMode ? (
                        <>
                          <td className="py-2.5 px-3 text-right font-mono text-sky-300 tabular-nums">
                            +{formatScore(roundGuess?.distanceScore ?? 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <span className="text-amber-300 font-semibold">
                              +{formatScore(roundGuess?.timeBonus ?? 0)}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              {!roundGuess || roundGuess.timedOut
                                ? 'Nepotvrzeno'
                                : `${roundGuess.elapsedSeconds.toLocaleString('cs-CZ')} s`}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 pl-2 text-right font-mono font-bold text-white tabular-nums">
                            +{formatScore(roundGuess?.score ?? 0)}
                          </td>
                        </>
                      ) : (
                        <td className="py-2.5 pr-3 pl-2 text-right font-mono font-bold text-white tabular-nums">
                          +{formatScore(roundGuess?.score ?? 0)} b.
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Spodní lišta: Další kolo ovládá host */}
          <div className="flex items-center justify-end gap-3 shrink-0">
            {isHost ? (
              <button
                type="button"
                disabled={isAdvancing}
                onClick={() => void handleNext()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm px-6 py-3 shadow-lg shadow-emerald-500/20 cursor-pointer"
              >
                {isAdvancing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    {isLastRound ? 'Zobrazit konečné výsledky' : 'Další kolo'}
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </>
                )}
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-4 py-2.5 text-xs font-medium text-slate-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                Čeká se, až host spustí {isLastRound ? 'konečné výsledky' : 'další kolo'}…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
