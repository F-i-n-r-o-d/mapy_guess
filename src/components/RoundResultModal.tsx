import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { ArrowRight, Clock, Flag, MapPin, Navigation, Trophy, Zap } from 'lucide-react';
import type { GameMode, RegionConfig, RoundResult } from '../types/game';
import { formatDistance, formatScore } from '../utils/geo';
import { guessMarkerIcon, targetMarkerIcon } from '../utils/mapIcons';
import { MapyLogoBadge, MapyTileLayer } from './MapyTileLayer';

interface RoundResultModalProps {
  apiKey: string;
  region: RegionConfig;
  gameMode: GameMode;
  maxRoundScore: number;
  result: RoundResult;
  totalRounds: number;
  onNextRound: () => void;
}

function FitBoundsController({ result }: { result: RoundResult }) {
  const map = useMap();

  useEffect(() => {
    map.invalidateSize({ animate: false });

    if (result.guess) {
      const bounds = L.latLngBounds([
        [result.guess.lat, result.guess.lng],
        [result.location.lat, result.location.lng],
      ]);

      map.fitBounds(bounds, {
        padding: [56, 56],
        maxZoom: 13,
        animate: true,
      });
    } else {
      map.setView([result.location.lat, result.location.lng], 10, { animate: true });
    }
  }, [map, result]);

  return null;
}

function getScoreAccent(
  score: number,
  maxScore: number,
  hasGuess: boolean,
): { bar: string; text: string; label: string } {
  if (!hasGuess) {
    return { bar: 'bg-rose-500', text: 'text-rose-400', label: 'Čas vypršel bez tipu' };
  }

  const ratio = score / maxScore;
  if (ratio >= 0.85) {
    return { bar: 'bg-emerald-400', text: 'text-emerald-400', label: 'Skvělý odhad!' };
  }
  if (ratio >= 0.5) {
    return { bar: 'bg-amber-400', text: 'text-amber-400', label: 'Velmi blízko!' };
  }
  if (ratio >= 0.2) {
    return { bar: 'bg-orange-400', text: 'text-orange-400', label: 'Dobrý pokus' };
  }
  return { bar: 'bg-rose-400', text: 'text-rose-400', label: 'Tentokrát to bylo dál' };
}

export function RoundResultModal({
  apiKey,
  region,
  gameMode,
  maxRoundScore,
  result,
  totalRounds,
  onNextRound,
}: RoundResultModalProps) {
  const isLastRound = result.roundNumber >= totalRounds;
  const hasGuess = result.guess !== null;
  const percentage = maxRoundScore > 0 ? Math.round((result.score / maxRoundScore) * 100) : 0;
  const accent = getScoreAccent(result.score, maxRoundScore, hasGuess);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        onNextRound();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNextRound]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-700/90 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Horní přehledová mapa se špendlíky a spojnicí */}
        <div className="relative h-[300px] sm:h-[400px] w-full shrink-0 border-b border-slate-800">
          <MapContainer
            center={[region.center.lat, region.center.lng]}
            zoom={region.defaultZoom}
            minZoom={region.minZoom}
            maxZoom={region.maxZoom}
            className="w-full h-full"
          >
            <MapyTileLayer apiKey={apiKey} />
            <FitBoundsController result={result} />

            {result.guess && (
              <>
                <Polyline
                  positions={[
                    [result.guess.lat, result.guess.lng],
                    [result.location.lat, result.location.lng],
                  ]}
                  pathOptions={{
                    color: '#0f172a',
                    weight: 5,
                    opacity: 0.45,
                  }}
                />
                <Polyline
                  positions={[
                    [result.guess.lat, result.guess.lng],
                    [result.location.lat, result.location.lng],
                  ]}
                  pathOptions={{
                    color: '#38bdf8',
                    weight: 3,
                    dashArray: '8 8',
                    opacity: 0.95,
                  }}
                />
                <Marker position={[result.guess.lat, result.guess.lng]} icon={guessMarkerIcon}>
                  <Tooltip direction="top" offset={[0, -2]}>
                    <span className="font-semibold">Tvůj tip</span>
                  </Tooltip>
                </Marker>
              </>
            )}

            <Marker
              position={[result.location.lat, result.location.lng]}
              icon={targetMarkerIcon}
            >
              <Tooltip direction="top" offset={[0, -2]} permanent>
                <span className="font-semibold">{result.location.name}</span>
              </Tooltip>
            </Marker>
          </MapContainer>

          <MapyLogoBadge />

          {/* Legenda v pravém horním rohu mapy */}
          <div className="absolute top-3 right-3 z-[400] flex items-center gap-3 rounded-xl bg-slate-950/90 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 shadow-lg">
            {hasGuess && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                Tvůj tip
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              Skutečná poloha
            </span>
          </div>
        </div>

        {/* Spodní informační panel výsledku kola */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Flag className="w-3.5 h-3.5 text-emerald-400" />
                Vyhodnocení kola {result.roundNumber} z{'\u00A0'}{totalRounds}
                <span className={accent.text}>• {accent.label}</span>
                {result.timedOut && hasGuess && (
                  <span className="inline-flex items-center gap-1 normal-case tracking-normal px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    <Clock className="w-3 h-3" />
                    Čas vypršel – započítán umístěný tip
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
                {result.location.name}
              </h2>
              <p className="text-sm text-slate-400 inline-flex items-center gap-1.5 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                {result.location.regionName}
                {result.location.districtName && (
                  <span className="text-slate-500">• okres {result.location.districtName}</span>
                )}
              </p>
            </div>

            {/* Karty: Vzdálenost, Rychlost (v módu Rychlík) a Celkové body */}
            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 min-w-[126px]">
                <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-sky-400" />
                  Vzdálenost
                </p>
                {gameMode === 'speed' ? (
                  <>
                    <p className="font-mono text-base font-bold text-sky-300 tabular-nums mt-0.5">
                      +{formatScore(result.distanceScore)} b.
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                      {result.distanceKm !== null ? formatDistance(result.distanceKm) : 'Bez tipu'}
                    </p>
                  </>
                ) : (
                  <p className="font-mono text-base font-bold text-white tabular-nums mt-0.5">
                    {result.distanceKm !== null ? formatDistance(result.distanceKm) : 'Bez tipu'}
                  </p>
                )}
              </div>

              {gameMode === 'speed' && (
                <div className="rounded-xl border border-amber-500/25 bg-slate-950/80 px-3.5 py-2.5 min-w-[126px]">
                  <p className="text-[11px] uppercase tracking-wider text-amber-300/90 flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-400" />
                    Rychlík bonus
                  </p>
                  <p className="font-mono text-base font-bold text-amber-300 tabular-nums mt-0.5">
                    +{formatScore(result.timeBonus)} b.
                  </p>
                  <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                    {result.timedOut
                      ? 'Nepotvrzeno'
                      : `Čas ${result.elapsedSeconds.toLocaleString('cs-CZ')} s`}
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 min-w-[136px]">
                <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Trophy className="w-3 h-3 text-amber-400" />
                  {gameMode === 'speed' ? 'Celkem za kolo' : 'Získané body'}
                </p>
                <p className={`font-mono text-base font-bold tabular-nums mt-0.5 ${accent.text}`}>
                  +{formatScore(result.score)}
                  <span className="text-xs text-slate-500 font-normal">
                    {' '}
                    / {formatScore(maxRoundScore)}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Progress bar skóre */}
          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${accent.bar}`}
                style={{ width: `${hasGuess ? Math.max(percentage, 2) : 0}%` }}
              />
            </div>
          </div>

          {/* Tlačítko Další lokace */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onNextRound}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-bold text-sm px-6 py-3 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
            >
              {isLastRound ? 'Zobrazit celkový výsledek' : 'Další lokace'}
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
