import { Fragment, useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { Award, MapPin, Navigation, RotateCcw, SlidersHorizontal, Trophy, Zap } from 'lucide-react';
import type { GameMode, RegionConfig, RoundResult } from '../types/game';
import { formatDistance, formatScore } from '../utils/geo';
import { guessMarkerIcon, targetMarkerIcon } from '../utils/mapIcons';
import { MapyLogoBadge, MapyTileLayer } from './MapyTileLayer';

interface GameSummaryProps {
  apiKey: string;
  region: RegionConfig;
  gameMode: GameMode;
  results: RoundResult[];
  totalScore: number;
  maxPossibleScore: number;
  onRestart: () => void;
  onGoToStart: () => void;
}

function FitAllResults({ results, region }: { results: RoundResult[]; region: RegionConfig }) {
  const map = useMap();

  useEffect(() => {
    const points: [number, number][] = [];
    for (const item of results) {
      if (item.guess) {
        points.push([item.guess.lat, item.guess.lng]);
      }
      points.push([item.location.lat, item.location.lng]);
    }

    map.invalidateSize({ animate: false });

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), {
        padding: [40, 40],
        maxZoom: 10,
      });
    } else {
      map.setView([region.center.lat, region.center.lng], region.defaultZoom);
    }
  }, [map, results, region]);

  return null;
}

export function GameSummary({
  apiKey,
  region,
  gameMode,
  results,
  totalScore,
  maxPossibleScore,
  onRestart,
  onGoToStart,
}: GameSummaryProps) {
  const percentage = maxPossibleScore > 0 ? Math.round((totalScore / maxPossibleScore) * 100) : 0;
  const guessedResults = results.filter((item) => item.distanceKm !== null);
  const averageDistanceKm =
    guessedResults.length > 0
      ? guessedResults.reduce((sum, item) => sum + (item.distanceKm ?? 0), 0) /
        guessedResults.length
      : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl overflow-hidden">
        {/* Hlavička se skóre */}
        <div className="p-6 sm:p-8 border-b border-slate-800 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Award className="w-4 h-4" />
              Hra dokončena • {region.name} • {gameMode === 'speed' ? 'Rychlík' : 'Klasik'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Celkový výsledek</h1>
            <p className="text-sm text-slate-400">
              Průměrná vzdálenost od cíle:{' '}
              <span className="font-mono font-semibold text-slate-200">
                {averageDistanceKm !== null ? formatDistance(averageDistanceKm) : 'Bez tipu'}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/90 px-6 py-4 text-left sm:text-right shrink-0">
            <p className="text-xs uppercase tracking-wider text-slate-400 flex sm:justify-end items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-400" />
              Celkové skóre
            </p>
            <p className="font-mono text-3xl font-extrabold text-emerald-400 tabular-nums mt-1">
              {formatScore(totalScore)}
              <span className="text-sm font-medium text-slate-500">
                {' '}
                / {formatScore(maxPossibleScore)}
              </span>
            </p>
            <div className="mt-2 h-2 w-full sm:w-48 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${totalScore > 0 ? Math.max(percentage, 2) : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Souhrnná mapa všech 5 kol */}
        <div className="relative h-[260px] sm:h-[310px] w-full border-b border-slate-800">
          <MapContainer
            center={[region.center.lat, region.center.lng]}
            zoom={region.defaultZoom}
            minZoom={region.minZoom}
            maxZoom={region.maxZoom}
            className="w-full h-full"
          >
            <MapyTileLayer apiKey={apiKey} />
            <FitAllResults results={results} region={region} />

            {results.map((item) => (
              <Fragment key={item.location.id}>
                {item.guess && (
                  <>
                    <Polyline
                      positions={[
                        [item.guess.lat, item.guess.lng],
                        [item.location.lat, item.location.lng],
                      ]}
                      pathOptions={{
                        color: '#38bdf8',
                        weight: 2.5,
                        dashArray: '6 6',
                        opacity: 0.9,
                      }}
                    />
                    <Marker position={[item.guess.lat, item.guess.lng]} icon={guessMarkerIcon}>
                      <Tooltip direction="top">
                        Kolo {item.roundNumber}: Tvůj tip (
                        {item.distanceKm !== null ? formatDistance(item.distanceKm) : 'Bez tipu'})
                      </Tooltip>
                    </Marker>
                  </>
                )}
                <Marker
                  position={[item.location.lat, item.location.lng]}
                  icon={targetMarkerIcon}
                >
                  <Tooltip direction="top">
                    Kolo {item.roundNumber}: {item.location.name}
                  </Tooltip>
                </Marker>
              </Fragment>
            ))}
          </MapContainer>
          <MapyLogoBadge />
        </div>

        {/* Přehled jednotlivých kol */}
        <div className="p-6 space-y-5">
          <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/60 overflow-hidden">
            {results.map((item) => (
              <div
                key={item.location.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <span className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {item.roundNumber}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.location.name}</p>
                    <p className="text-xs text-slate-400 inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-500" />
                      {item.location.regionName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 pl-10 sm:pl-0">
                  <span className="text-xs font-mono text-slate-400 inline-flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-sky-400" />
                    {item.distanceKm !== null ? formatDistance(item.distanceKm) : 'Čas vypršel'}
                  </span>
                  {gameMode === 'speed' && (
                    <span className="text-xs font-mono text-amber-300 inline-flex items-center gap-0.5">
                      <Zap className="w-3 h-3 text-amber-400" />+{formatScore(item.timeBonus)}
                    </span>
                  )}
                  <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums min-w-[78px] text-right">
                    +{formatScore(item.score)} b.
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <button
              type="button"
              onClick={onGoToStart}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-slate-200 font-semibold text-sm px-5 py-3 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Změnit čas / nastavení
            </button>

            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-bold text-sm px-6 py-3 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 stroke-[2.5]" />
              Hrát znovu ({results.length}{' '}
              {results.length === 1 ? 'kolo' : results.length <= 4 ? 'kola' : 'kol'})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
