import {
  Building2,
  Clock,
  Compass,
  Database,
  Filter,
  HardDrive,
  Home,
  Loader2,
  MapPin,
  Mountain,
  Navigation,
  Play,
  RotateCcw,
  Shield,
  Tag,
  Trees,
  Trophy,
} from 'lucide-react';
import { ROUNDS_PER_GAME, TIME_LIMIT_OPTIONS } from '../config/regions';
import type { LocationsDataSource } from '../services/locationsRepository';
import type {
  GameFilters,
  LocationDifficulty,
  LocationEnvironment,
  LocationTag,
  RegionConfig,
  TimeLimitSeconds,
} from '../types/game';
import { formatScore } from '../utils/geo';
import { AppVersionBadge } from './AppVersionBadge';

interface StartScreenProps {
  region: RegionConfig;
  selectedTimeLimit: TimeLimitSeconds;
  onSelectTimeLimit: (limit: TimeLimitSeconds) => void;
  filters: GameFilters;
  onChangeFilters: (next: GameFilters) => void;
  onResetFilters: () => void;
  availableRegions: string[];
  availableTags: LocationTag[];
  tagCounts: Record<string, number>;
  totalLocationsCount: number;
  matchingLocationsCount: number;
  dataSource: LocationsDataSource;
  dataNotice?: string;
  isLoadingLocations: boolean;
  onStartGame: () => void;
  onOpenAdmin: () => void;
}

const ENVIRONMENT_OPTIONS: {
  value: LocationEnvironment;
  label: string;
  Icon: typeof Building2;
}[] = [
  { value: 'city', label: 'Města', Icon: Building2 },
  { value: 'village', label: 'Vesnice', Icon: Home },
  { value: 'mountains', label: 'Hory', Icon: Mountain },
  { value: 'countryside', label: 'Venkov', Icon: Trees },
];

const DIFFICULTY_OPTIONS: { value: LocationDifficulty | ''; label: string }[] = [
  { value: '', label: 'Všechny obtížnosti' },
  { value: 'easy', label: 'Lehká' },
  { value: 'medium', label: 'Střední' },
  { value: 'hard', label: 'Těžká' },
];

function formatRoundsLabel(count: number): string {
  if (count === 1) return '1 kolo';
  if (count >= 2 && count <= 4) return `${count} kola`;
  return `${count} kol`;
}

export function StartScreen({
  region,
  selectedTimeLimit,
  onSelectTimeLimit,
  filters,
  onChangeFilters,
  onResetFilters,
  availableRegions,
  availableTags,
  tagCounts,
  totalLocationsCount,
  matchingLocationsCount,
  dataSource,
  dataNotice,
  isLoadingLocations,
  onStartGame,
  onOpenAdmin,
}: StartScreenProps) {
  const plannedRounds = Math.min(ROUNDS_PER_GAME, matchingLocationsCount);
  const hasActiveFilters =
    filters.environments.length > 0 ||
    filters.regionName !== null ||
    filters.difficulty !== null ||
    filters.onlyInhabited ||
    filters.tags.length > 0;

  const toggleEnvironment = (envValue: LocationEnvironment) => {
    const exists = filters.environments.includes(envValue);
    const nextEnvironments = exists
      ? filters.environments.filter((item) => item !== envValue)
      : [...filters.environments, envValue];

    onChangeFilters({
      ...filters,
      environments: nextEnvironments,
    });
  };

  const toggleTag = (slug: string) => {
    const exists = filters.tags.includes(slug);
    const nextTags = exists
      ? filters.tags.filter((item) => item !== slug)
      : [...filters.tags, slug];

    onChangeFilters({
      ...filters,
      tags: nextTags,
    });
  };

  const canStart = !isLoadingLocations && matchingLocationsCount > 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Jemná atmosféra na pozadí */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.16),_transparent_55%),radial-gradient(circle_at_bottom_right,_rgba(14,165,233,0.12),_transparent_45%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl rounded-3xl border border-slate-800/90 bg-slate-900/90 backdrop-blur-xl shadow-2xl overflow-hidden">
        {/* Hlavička */}
        <div className="px-6 sm:px-8 pt-7 pb-6 border-b border-slate-800/80 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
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

            <div className="flex items-center gap-2 flex-wrap">
              <span
                title={
                  dataNotice ??
                  (dataSource === 'firebase'
                    ? 'Lokace načteny z Cloud Firestore'
                    : 'Lokace načteny z lokální zálohy')
                }
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                  dataSource === 'firebase'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-950 border-slate-700/80 text-slate-400'
                }`}
              >
                {dataSource === 'firebase' ? (
                  <Database className="w-3 h-3" />
                ) : (
                  <HardDrive className="w-3 h-3" />
                )}
                {isLoadingLocations
                  ? 'Načítám…'
                  : dataSource === 'firebase'
                    ? `Firestore (${totalLocationsCount})`
                    : `Lokální data (${totalLocationsCount})`}
              </span>

              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-slate-950 border border-slate-700/80 text-slate-200">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                {region.name}
              </span>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            Ocitneš se na české silnici v 360° Google Street View. Rozhlédni se, projeď kousek po
            silnici pro indicie a co nejpřesněji označ svou polohu v mapě Mapy.com.
          </p>

          {/* Rychlý přehled parametrů hry */}
          <div className="grid grid-cols-2 gap-3 pt-0.5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center gap-2.5">
              <Navigation className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Délka hry</p>
                <p className="font-mono text-sm font-bold text-white">
                  {isLoadingLocations ? '—' : formatRoundsLabel(plannedRounds)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center gap-2.5">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Maximum</p>
                <p className="font-mono text-sm font-bold text-white">
                  {isLoadingLocations ? '—' : `${formatScore(plannedRounds * region.maxScore)} b.`}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Nastavení hry */}
        <div className="p-6 sm:p-8 space-y-6">
          {/* 1. Časový limit */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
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
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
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

          {/* 2. Filtry lokací */}
          <div className="space-y-3.5 rounded-2xl border border-slate-800/90 bg-slate-950/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-sky-400" />
                Výběr lokací (volitelné filtry)
              </span>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Vymazat filtry
                </button>
              )}
            </div>

            {/* Typ prostředí */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ENVIRONMENT_OPTIONS.map(({ value, label, Icon }) => {
                const isActive = filters.environments.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => toggleEnvironment(value)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Kraj + Obtížnost */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                aria-label="Filtr podle kraje"
                value={filters.regionName ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    regionName: e.target.value ? e.target.value : null,
                  })
                }
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 focus:border-emerald-400 focus:outline-none"
              >
                <option value="">Všechny kraje</option>
                {availableRegions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtr podle obtížnosti"
                value={filters.difficulty ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    difficulty: e.target.value
                      ? (e.target.value as LocationDifficulty)
                      : null,
                  })
                }
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 focus:border-emerald-400 focus:outline-none"
              >
                {DIFFICULTY_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Přepínač obydlenosti */}
            <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer select-none">
              <span className="text-xs text-slate-300">
                Vynechat odlehlá neobydlená místa{' '}
                <span className="text-slate-500">(ponechat jen obce a blízké okolí)</span>
              </span>
              <input
                type="checkbox"
                checked={filters.onlyInhabited}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    onlyInhabited: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-700 bg-slate-900 accent-emerald-500 cursor-pointer"
              />
            </label>

            {/* Filtr podle tagů (logické OR; nevybrané = vše; 0 lokací = disabled) */}
            {availableTags.length > 0 && (
              <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                    <Tag className="w-3 h-3 text-emerald-400" />
                    Tagy
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {filters.tags.length === 0
                      ? 'Bez výběru = všechny tagy'
                      : `Vybráno: ${filters.tags.length} (alespoň jeden)`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {availableTags.map((tag) => {
                    const count = tagCounts[tag.slug] ?? 0;
                    const isSelected = filters.tags.includes(tag.slug);
                    const isDisabled = count === 0 && !isSelected;

                    return (
                      <button
                        key={tag.slug}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => toggleTag(tag.slug)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all ${
                          isSelected
                            ? count === 0
                              ? 'border-amber-400/70 bg-amber-500/15 text-amber-200 cursor-pointer'
                              : 'border-emerald-400 bg-emerald-500/20 text-emerald-200 cursor-pointer'
                            : isDisabled
                              ? 'border-slate-800/60 bg-slate-950/40 text-slate-600 cursor-not-allowed'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer'
                        }`}
                      >
                        <span>{tag.label}</span>
                        <span
                          className={`font-mono text-[10px] ${
                            isSelected
                              ? count === 0
                                ? 'text-amber-300/90'
                                : 'text-emerald-300/90'
                              : isDisabled
                                ? 'text-slate-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Živé počítadlo odpovídajících lokací */}
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs">
              {isLoadingLocations ? (
                <span className="text-slate-400 inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  Načítám dostupné lokace…
                </span>
              ) : matchingLocationsCount > 0 ? (
                <span className="text-slate-400">
                  Odpovídá{' '}
                  <strong className="font-mono text-emerald-300">{matchingLocationsCount}</strong> z{' '}
                  <span className="font-mono text-slate-300">{totalLocationsCount}</span> lokací
                </span>
              ) : (
                <span className="text-amber-300 font-medium">
                  Žádná lokace neodpovídá této kombinaci filtrů – zkus je uvolnit.
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={!canStart}
            onClick={onStartGame}
            className={`w-full py-3.5 px-6 rounded-xl font-extrabold text-base tracking-wide inline-flex items-center justify-center gap-2.5 transition-all ${
              canStart
                ? 'bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 shadow-xl shadow-emerald-500/20 cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {isLoadingLocations ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Načítám databázi lokací…
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" />
                Spustit hru ({formatRoundsLabel(plannedRounds)})
              </>
            )}
          </button>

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
