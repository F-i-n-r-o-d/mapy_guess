import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Clock,
  Compass,
  Database,
  Filter,
  HardDrive,
  HelpCircle,
  Home,
  Loader2,
  MapPin,
  Minus,
  Mountain,
  Navigation,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Tag,
  Trees,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  GAME_MODE_OPTIONS,
  MAX_ROUNDS_PER_GAME,
  MIN_ROUNDS_PER_GAME,
  TIME_LIMIT_OPTIONS,
} from '../config/regions';
import {
  filterLocations,
  type LocationsDataSource,
} from '../services/locationsRepository';
import type {
  GameFilters,
  GameLocation,
  GameMode,
  LocationDifficulty,
  LocationEnvironment,
  LocationTag,
  RegionConfig,
  TagFilterMode,
  TimeLimitSeconds,
} from '../types/game';
import { formatScore } from '../utils/geo';
import { AppVersionBadge } from './AppVersionBadge';
import { TagLogicSummary } from './TagLogicSummary';

interface StartScreenProps {
  region: RegionConfig;
  gameMode: GameMode;
  onSelectGameMode: (mode: GameMode) => void;
  maxRoundScore: number;
  roundsCount: number;
  maxSelectableRounds: number;
  onChangeRoundsCount: (count: number) => void;
  selectedTimeLimit: TimeLimitSeconds;
  onSelectTimeLimit: (limit: TimeLimitSeconds) => void;
  filters: GameFilters;
  onChangeFilters: (next: GameFilters) => void;
  onResetFilters: () => void;
  allLocations: GameLocation[];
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
  onBackToMenu: () => void;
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
  gameMode,
  onSelectGameMode,
  maxRoundScore,
  roundsCount,
  maxSelectableRounds,
  onChangeRoundsCount,
  selectedTimeLimit,
  onSelectTimeLimit,
  filters,
  onChangeFilters,
  onResetFilters,
  allLocations,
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
  onBackToMenu,
}: StartScreenProps) {
  const [openHintMode, setOpenHintMode] = useState<GameMode | null>(null);

  const effectiveMaxRounds = Math.max(
    MIN_ROUNDS_PER_GAME,
    Math.min(MAX_ROUNDS_PER_GAME, maxSelectableRounds || MAX_ROUNDS_PER_GAME),
  );
  const plannedRounds = Math.min(roundsCount, matchingLocationsCount);

  const hasActiveFilters =
    filters.environments.length > 0 ||
    filters.regionName !== null ||
    filters.difficulty !== null ||
    filters.onlyInhabited ||
    filters.tags.length > 0;

  // Pomocná funkce: spočítá, kolik lokací by zbylo po aplikaci daného filtru
  const projectCount = (nextFilters: GameFilters): number =>
    filterLocations(allLocations, nextFilters).length;

  const canApplyFilters = (nextFilters: GameFilters): boolean => {
    if (isLoadingLocations) return false;
    return projectCount(nextFilters) >= roundsCount;
  };

  const toggleEnvironment = (envValue: LocationEnvironment) => {
    const exists = filters.environments.includes(envValue);
    const nextEnvironments = exists
      ? filters.environments.filter((item) => item !== envValue)
      : [...filters.environments, envValue];

    const nextFilters: GameFilters = {
      ...filters,
      environments: nextEnvironments,
    };
    if (!canApplyFilters(nextFilters)) return;
    onChangeFilters(nextFilters);
  };

  const toggleTag = (slug: string) => {
    const exists = filters.tags.includes(slug);
    const nextTags = exists
      ? filters.tags.filter((item) => item !== slug)
      : [...filters.tags, slug];

    const nextFilters: GameFilters = {
      ...filters,
      tags: nextTags,
    };
    if (!canApplyFilters(nextFilters)) return;
    onChangeFilters(nextFilters);
  };

  const handleTagModeChange = (nextMode: TagFilterMode) => {
    if (nextMode === filters.tagMode) return;
    const nextFilters: GameFilters = { ...filters, tagMode: nextMode };
    if (!canApplyFilters(nextFilters)) return;
    onChangeFilters(nextFilters);
  };

  const projectedAndCount = projectCount({ ...filters, tagMode: 'and' });
  const canSwitchToAnd =
    filters.tagMode === 'and' || isLoadingLocations || projectedAndCount >= roundsCount;

  const selectedTagObjects = useMemo(() => {
    const bySlug = new Map(availableTags.map((t) => [t.slug, t]));
    return filters.tags
      .map((slug) => bySlug.get(slug))
      .filter((item): item is LocationTag => Boolean(item));
  }, [availableTags, filters.tags]);

  // Seřazení tagů sestupně podle počtu odpovídajících lokací (při shodě česky abecedně)
  const sortedTagEntries = useMemo(() => {
    return availableTags
      .map((tag) => {
        const isSelected = filters.tags.includes(tag.slug);
        const nextTags = isSelected
          ? filters.tags.filter((item) => item !== tag.slug)
          : [...filters.tags, tag.slug];
        const projected = filterLocations(allLocations, { ...filters, tags: nextTags }).length;

        // V režimu AND při už vybraných tazích ukazuje počet lokací v průniku po přidání tohoto tagu
        const displayCount =
          filters.tagMode === 'and' && filters.tags.length > 0 && !isSelected
            ? projected
            : (tagCounts[tag.slug] ?? 0);

        return {
          tag,
          isSelected,
          projected,
          displayCount,
        };
      })
      .sort((a, b) => {
        if (b.displayCount !== a.displayCount) {
          return b.displayCount - a.displayCount;
        }
        return a.tag.label.localeCompare(b.tag.label, 'cs');
      });
  }, [availableTags, allLocations, filters, tagCounts]);

  const inhabitedProjectedCount = projectCount({ ...filters, onlyInhabited: true });
  const canToggleOnlyInhabited =
    filters.onlyInhabited || inhabitedProjectedCount >= roundsCount;

  const canStart = !isLoadingLocations && matchingLocationsCount >= roundsCount && plannedRounds > 0;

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
              <button
                type="button"
                onClick={onBackToMenu}
                aria-label="Zpět na výběr režimu"
                title="Zpět na výběr Singleplayer / Multiplayer"
                className="rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-800 p-2.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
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
            Ocitneš se na české silnici v{'\u00A0'}360° Google Street View. Rozhlédni se, projeď kousek
            po silnici pro indicie a{'\u00A0'}co nejpřesněji označ svou polohu v{'\u00A0'}mapě Mapy.com.
          </p>

          {/* Přehled parametrů hry: Editovatelná délka hry (1–20) + dynamické maximum bodů */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <Navigation className="w-4 h-4 text-sky-400 shrink-0" />
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Délka hry</p>
                  <p className="text-[11px] text-slate-500">
                    1–{effectiveMaxRounds} {effectiveMaxRounds === 1 ? 'kolo' : 'kol'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isLoadingLocations || roundsCount <= MIN_ROUNDS_PER_GAME}
                  onClick={() => onChangeRoundsCount(roundsCount - 1)}
                  aria-label="Snížit počet kol"
                  className="w-7 h-7 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 flex items-center justify-center text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  aria-label="Počet kol"
                  min={MIN_ROUNDS_PER_GAME}
                  max={effectiveMaxRounds}
                  disabled={isLoadingLocations}
                  value={roundsCount}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) onChangeRoundsCount(parsed);
                  }}
                  className="w-12 rounded-lg border border-slate-700/80 bg-slate-900 py-1 text-center font-mono text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isLoadingLocations || roundsCount >= effectiveMaxRounds}
                  onClick={() => onChangeRoundsCount(roundsCount + 1)}
                  aria-label="Zvýšit počet kol"
                  className="w-7 h-7 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 flex items-center justify-center text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center gap-2.5">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Maximum ({gameMode === 'speed' ? 'Rychlík' : 'Klasik'})
                </p>
                <p className="font-mono text-sm font-bold text-white">
                  {isLoadingLocations
                    ? '—'
                    : `${formatScore(roundsCount * maxRoundScore)} b.`}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Nastavení hry */}
        <div className="p-6 sm:p-8 space-y-5">
          {/* 1. Herní mód (Klasik vs. Rychlík) s hinty */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Mód počítání skóre
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GAME_MODE_OPTIONS.map((option) => {
                const isSelected = option.value === gameMode;
                const isHintOpen = openHintMode === option.value;

                return (
                  <div key={option.value} className="relative">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectGameMode(option.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectGameMode(option.value);
                        }
                      }}
                      className={`rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? option.value === 'speed'
                            ? 'border-amber-400 bg-amber-500/15 text-white shadow-lg shadow-amber-500/10'
                            : 'border-emerald-400 bg-emerald-500/15 text-white shadow-lg shadow-emerald-500/10'
                          : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            option.value === 'speed'
                              ? isSelected
                                ? 'bg-amber-500/25 text-amber-300'
                                : 'bg-slate-900 text-amber-400/70'
                              : isSelected
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : 'bg-slate-900 text-emerald-400/70'
                          }`}
                        >
                          {option.value === 'speed' ? (
                            <Zap className="w-4 h-4" />
                          ) : (
                            <Compass className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-bold leading-tight">{option.label}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">{option.shortHint}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`Nápověda k\u00A0módu ${option.label}`}
                        onMouseEnter={() => setOpenHintMode(option.value)}
                        onMouseLeave={() => setOpenHintMode((prev) => (prev === option.value ? null : prev))}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenHintMode((prev) => (prev === option.value ? null : option.value));
                        }}
                        className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                      >
                        <HelpCircle className="w-4 h-4" />
                      </button>
                    </div>

                    {isHintOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-300 leading-relaxed shadow-2xl">
                        {option.tooltip}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Časový limit */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                Časový limit na kolo
              </label>
              <span className="text-xs text-slate-500">
                {gameMode === 'speed'
                  ? 'Rychlejší potvrzení = vyšší bonus za čas'
                  : 'Po vypršení se započítá aktuální špendlík'}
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

          {/* 3. Filtry lokací (obousměrně propojené s délkou hry) */}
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
                const nextEnvironments = isActive
                  ? filters.environments.filter((item) => item !== value)
                  : [...filters.environments, value];
                const projected = projectCount({ ...filters, environments: nextEnvironments });
                const isDisabled = !isLoadingLocations && projected < roundsCount;

                return (
                  <button
                    key={value}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => toggleEnvironment(value)}
                    title={
                      isDisabled
                        ? `Zbylo by jen ${projected} lokací (potřeba alespoň ${roundsCount}). Sniž délku hry.`
                        : undefined
                    }
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                      isActive
                        ? 'border-sky-400 bg-sky-500/15 text-sky-200 cursor-pointer'
                        : isDisabled
                          ? 'border-slate-800/60 bg-slate-950/40 text-slate-600 cursor-not-allowed'
                          : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700 hover:text-white cursor-pointer'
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
                onChange={(e) => {
                  const nextRegion = e.target.value ? e.target.value : null;
                  const nextFilters = { ...filters, regionName: nextRegion };
                  if (!canApplyFilters(nextFilters)) return;
                  onChangeFilters(nextFilters);
                }}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 focus:border-emerald-400 focus:outline-none"
              >
                <option value="">Všechny kraje</option>
                {availableRegions.map((name) => {
                  const projected = projectCount({ ...filters, regionName: name });
                  const disabled = !isLoadingLocations && projected < roundsCount && filters.regionName !== name;
                  return (
                    <option key={name} value={name} disabled={disabled}>
                      {name} ({projected})
                    </option>
                  );
                })}
              </select>

              <select
                aria-label="Filtr podle obtížnosti"
                value={filters.difficulty ?? ''}
                onChange={(e) => {
                  const nextDiff = e.target.value
                    ? (e.target.value as LocationDifficulty)
                    : null;
                  const nextFilters = { ...filters, difficulty: nextDiff };
                  if (!canApplyFilters(nextFilters)) return;
                  onChangeFilters(nextFilters);
                }}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 focus:border-emerald-400 focus:outline-none"
              >
                {DIFFICULTY_OPTIONS.map((opt) => {
                  const nextDiff = opt.value ? (opt.value as LocationDifficulty) : null;
                  const projected = projectCount({ ...filters, difficulty: nextDiff });
                  const disabled =
                    Boolean(nextDiff) &&
                    !isLoadingLocations &&
                    projected < roundsCount &&
                    filters.difficulty !== nextDiff;
                  return (
                    <option key={opt.label} value={opt.value} disabled={disabled}>
                      {nextDiff ? `${opt.label} (${projected})` : opt.label}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Přepínač obydlenosti */}
            <label
              title={
                !canToggleOnlyInhabited
                  ? `Obydlených lokací je při těchto filtrech jen ${inhabitedProjectedCount} (potřeba alespoň ${roundsCount}). Sniž délku hry.`
                  : undefined
              }
              className={`flex items-center justify-between gap-3 pt-1 select-none ${
                canToggleOnlyInhabited ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
              }`}
            >
              <span className="text-xs text-slate-300">
                Vynechat odlehlá neobydlená místa{' '}
                <span className="text-slate-500">(ponechat jen obce a{'\u00A0'}blízké okolí)</span>
              </span>
              <input
                type="checkbox"
                disabled={!canToggleOnlyInhabited}
                checked={filters.onlyInhabited}
                onChange={(e) => {
                  const nextFilters = { ...filters, onlyInhabited: e.target.checked };
                  if (!canApplyFilters(nextFilters)) return;
                  onChangeFilters(nextFilters);
                }}
                className="h-4 w-4 rounded border-slate-700 bg-slate-900 accent-emerald-500 cursor-pointer disabled:cursor-not-allowed"
              />
            </label>

            {/* Filtr podle tagů (OR / AND přepínač, česká logická věta, řazení podle počtu lokací) */}
            {sortedTagEntries.length > 0 && (
              <div className="pt-2.5 border-t border-slate-800/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                    <Tag className="w-3 h-3 text-emerald-400" />
                    Tagy
                  </span>

                  {/* Přepínač logiky OR (sjednocení) vs. AND (průnik) */}
                  <div
                    role="group"
                    aria-label="Logika výběru tagů"
                    className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleTagModeChange('or')}
                      className={`rounded-md px-2 py-0.5 font-semibold transition-colors cursor-pointer ${
                        filters.tagMode === 'or'
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/35'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      Alespoň jeden (OR)
                    </button>
                    <button
                      type="button"
                      disabled={!canSwitchToAnd}
                      onClick={() => handleTagModeChange('and')}
                      title={
                        !canSwitchToAnd
                          ? `V\u00A0režimu AND by zbylo jen ${projectedAndCount} lokací (zvoleno ${roundsCount} kol). Sniž délku hry nebo uprav vybrané tagy.`
                          : 'Lokace musí mít všechny vybrané tagy zároveň'
                      }
                      className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                        filters.tagMode === 'and'
                          ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35 cursor-pointer'
                          : !canSwitchToAnd
                            ? 'text-slate-600 border border-transparent cursor-not-allowed'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent cursor-pointer'
                      }`}
                    >
                      Všechny zároveň (AND)
                    </button>
                  </div>
                </div>

                {/* Přirozená česká věta vysvětlující aktuální logiku podvýběru */}
                <TagLogicSummary selectedTags={selectedTagObjects} tagMode={filters.tagMode} />

                <div className="flex flex-wrap gap-1.5">
                  {sortedTagEntries.map(({ tag, isSelected, projected, displayCount }) => {
                    const isDisabled =
                      !isLoadingLocations &&
                      (displayCount === 0 || projected < roundsCount) &&
                      !isSelected;
                    const isLockedSelected =
                      !isLoadingLocations && isSelected && projected < roundsCount;

                    return (
                      <button
                        key={tag.slug}
                        type="button"
                        disabled={isDisabled || isLockedSelected}
                        onClick={() => toggleTag(tag.slug)}
                        title={
                          isDisabled
                            ? displayCount === 0
                              ? 'Žádná lokace s\u00A0tímto tagem při ostatních filtrech'
                              : `Zbylo by jen ${projected} lokací (zvoleno ${roundsCount} kol). Sniž délku hry.`
                            : isLockedSelected
                              ? `Odznačením by zbylo méně než ${roundsCount} lokací.`
                              : undefined
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all ${
                          isSelected
                            ? filters.tagMode === 'and'
                              ? 'border-sky-400 bg-sky-500/20 text-sky-200 cursor-pointer'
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
                              ? filters.tagMode === 'and'
                                ? 'text-sky-300/90'
                                : 'text-emerald-300/90'
                              : isDisabled
                                ? 'text-slate-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {displayCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Živé počítadlo odpovídajících lokací */}
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap text-xs">
              {isLoadingLocations ? (
                <span className="text-slate-400 inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  Načítám dostupné lokace…
                </span>
              ) : (
                <>
                  <span className="text-slate-400">
                    Odpovídá{' '}
                    <strong className="font-mono text-emerald-300">{matchingLocationsCount}</strong>{' '}
                    z{'\u00A0'}<span className="font-mono text-slate-300">{totalLocationsCount}</span> lokací
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Pro užší filtry sniž délku hry (min. 1 kolo)
                  </span>
                </>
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
                Spustit hru ({formatRoundsLabel(plannedRounds)} •{' '}
                {gameMode === 'speed' ? 'Rychlík' : 'Klasik'})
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
