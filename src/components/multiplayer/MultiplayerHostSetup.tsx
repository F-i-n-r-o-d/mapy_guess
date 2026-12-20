import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Clock,
  Compass,
  Dices,
  Filter,
  HelpCircle,
  Home,
  Loader2,
  Minus,
  Mountain,
  Navigation,
  Plus,
  Presentation,
  RotateCcw,
  Tag,
  Trees,
  Trophy,
  User,
  Users,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_GAME_MODE,
  DEFAULT_REGION_CODE,
  DEFAULT_ROUNDS_PER_GAME,
  GAME_MODE_OPTIONS,
  getMaxRoundScore,
  getRegionConfig,
  MAX_ROUNDS_PER_GAME,
  MIN_ROUNDS_PER_GAME,
} from '../../config/regions';
import {
  filterLocations,
  filterLocationsWithoutTags,
} from '../../services/locationsRepository';
import { createMultiplayerRoom } from '../../services/multiplayerRepository';
import {
  DEFAULT_GAME_FILTERS,
  type GameFilters,
  type GameLocation,
  type GameMode,
  type LocationDifficulty,
  type LocationEnvironment,
  type LocationTag,
  type TagFilterMode,
} from '../../types/game';
import type { MultiplayerTimeLimitSeconds } from '../../types/multiplayer';
import { formatScore } from '../../utils/geo';
import { generateRandomCzechNickname } from '../../utils/nicknames';
import { MAX_NICKNAME_LENGTH, MIN_NICKNAME_LENGTH } from '../../utils/roomCode';
import { TagLogicSummary } from '../TagLogicSummary';

interface MultiplayerHostSetupProps {
  allLocations: GameLocation[];
  availableTags: LocationTag[];
  isLoadingLocations: boolean;
  onBack: () => void;
  onRoomCreated: (code: string) => void;
}

const MULTIPLAYER_TIME_OPTIONS: {
  value: MultiplayerTimeLimitSeconds;
  label: string;
  hint: string;
}[] = [
  { value: 30, label: '30 s', hint: 'Rychlé tempo' },
  { value: 60, label: '60 s', hint: 'Vyvážené' },
  { value: 120, label: '2 min', hint: 'Maximum pro MP' },
];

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

export function MultiplayerHostSetup({
  allLocations,
  availableTags,
  isLoadingLocations,
  onBack,
  onRoomCreated,
}: MultiplayerHostSetupProps) {
  const region = useMemo(() => getRegionConfig(DEFAULT_REGION_CODE), []);

  const [step, setStep] = useState<'settings' | 'identity'>('settings');
  const [gameMode, setGameMode] = useState<GameMode>(DEFAULT_GAME_MODE);
  const [timeLimitSeconds, setTimeLimitSeconds] = useState<MultiplayerTimeLimitSeconds>(30);
  const [roundsCount, setRoundsCount] = useState<number>(DEFAULT_ROUNDS_PER_GAME);
  const [filters, setFilters] = useState<GameFilters>(DEFAULT_GAME_FILTERS);
  const [openHintMode, setOpenHintMode] = useState<GameMode | null>(null);

  const [hostIsModeratorOnly, setHostIsModeratorOnly] = useState(false);
  const [nickname, setNickname] = useState(() => generateRandomCzechNickname());
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const baseFiltered = useMemo(
    () => filterLocationsWithoutTags(allLocations, filters),
    [allLocations, filters],
  );
  const matchingLocations = useMemo(
    () => filterLocations(allLocations, filters),
    [allLocations, filters],
  );

  const effectiveMaxRounds = Math.max(
    MIN_ROUNDS_PER_GAME,
    Math.min(MAX_ROUNDS_PER_GAME, matchingLocations.length || MAX_ROUNDS_PER_GAME),
  );
  const clampedRounds = Math.min(roundsCount, effectiveMaxRounds);

  const availableRegions = useMemo(() => {
    const unique = new Set(allLocations.map((loc) => loc.regionName));
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'cs'));
  }, [allLocations]);

  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const loc of baseFiltered) {
      for (const slug of loc.tags) {
        counts[slug] = (counts[slug] ?? 0) + 1;
      }
    }
    return counts;
  }, [baseFiltered]);

  const projectCount = (nextFilters: GameFilters) =>
    filterLocations(allLocations, nextFilters).length;

  const canApplyFilters = (nextFilters: GameFilters) =>
    !isLoadingLocations && projectCount(nextFilters) >= clampedRounds;

  const toggleEnvironment = (envValue: LocationEnvironment) => {
    const exists = filters.environments.includes(envValue);
    const nextEnvironments = exists
      ? filters.environments.filter((i) => i !== envValue)
      : [...filters.environments, envValue];
    const next = { ...filters, environments: nextEnvironments };
    if (canApplyFilters(next)) setFilters(next);
  };

  const toggleTag = (slug: string) => {
    const exists = filters.tags.includes(slug);
    const nextTags = exists ? filters.tags.filter((i) => i !== slug) : [...filters.tags, slug];
    const next = { ...filters, tags: nextTags };
    if (canApplyFilters(next)) setFilters(next);
  };

  const handleTagModeChange = (nextMode: TagFilterMode) => {
    const next = { ...filters, tagMode: nextMode };
    if (canApplyFilters(next)) setFilters(next);
  };

  const sortedTagEntries = useMemo(() => {
    return availableTags
      .map((tag) => {
        const isSelected = filters.tags.includes(tag.slug);
        const nextTags = isSelected
          ? filters.tags.filter((i) => i !== tag.slug)
          : [...filters.tags, tag.slug];
        const projected = filterLocations(allLocations, { ...filters, tags: nextTags }).length;
        const displayCount =
          filters.tagMode === 'and' && filters.tags.length > 0 && !isSelected
            ? projected
            : (tagCounts[tag.slug] ?? 0);
        return { tag, isSelected, projected, displayCount };
      })
      .sort((a, b) => {
        if (b.displayCount !== a.displayCount) return b.displayCount - a.displayCount;
        return a.tag.label.localeCompare(b.tag.label, 'cs');
      });
  }, [availableTags, allLocations, filters, tagCounts]);

  const selectedTagObjects = useMemo(() => {
    const map = new Map(availableTags.map((t) => [t.slug, t]));
    return filters.tags.map((s) => map.get(s)).filter((t): t is LocationTag => Boolean(t));
  }, [availableTags, filters.tags]);

  const maxRoundScore = getMaxRoundScore(region, gameMode);
  const projectedAndCount = projectCount({ ...filters, tagMode: 'and' });
  const canSwitchToAnd =
    filters.tagMode === 'and' || isLoadingLocations || projectedAndCount >= clampedRounds;
  const inhabitedProjected = projectCount({ ...filters, onlyInhabited: true });
  const canToggleInhabited = filters.onlyInhabited || inhabitedProjected >= clampedRounds;

  const hasActiveFilters =
    filters.environments.length > 0 ||
    filters.regionName !== null ||
    filters.difficulty !== null ||
    filters.onlyInhabited ||
    filters.tags.length > 0;

  const handleCreateRoom = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!hostIsModeratorOnly && nickname.trim().length < MIN_NICKNAME_LENGTH) {
      setError(`Přezdívka musí mít alespoň ${MIN_NICKNAME_LENGTH} znaky.`);
      return;
    }

    setIsCreating(true);
    try {
      const { code } = await createMultiplayerRoom({
        settings: {
          regionCode: DEFAULT_REGION_CODE,
          gameMode,
          timeLimitSeconds,
          roundsCount: clampedRounds,
          filters,
        },
        filteredPool: matchingLocations,
        hostIsModeratorOnly,
        hostNickname: nickname.trim(),
      });

      onRoomCreated(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nepodařilo se vytvořit místnost.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-800/90 bg-slate-900/95 shadow-2xl overflow-hidden">
        {/* Hlavička */}
        <div className="px-6 sm:px-8 py-5 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={step === 'identity' ? () => setStep('settings') : onBack}
              className="rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 p-2 text-slate-300 cursor-pointer"
              aria-label="Zpět"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                Multiplayer • Krok {step === 'settings' ? '1\u00A0z\u00A02' : '2\u00A0z\u00A02'}
              </p>
              <h1 className="text-xl font-extrabold text-white">
                {step === 'settings' ? 'Nastavení nové místnosti' : 'Tvá role a\u00A0přezdívka'}
              </h1>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300">
            <Users className="w-3.5 h-3.5" />
            Max 20 hráčů
          </span>
        </div>

        {step === 'settings' ? (
          <div className="p-6 sm:p-8 space-y-5">
            {/* Délka hry + Maximum */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Navigation className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Délka hry</p>
                    <p className="text-[11px] text-slate-500">1–{effectiveMaxRounds} kol</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isLoadingLocations || clampedRounds <= MIN_ROUNDS_PER_GAME}
                    onClick={() => setRoundsCount(Math.max(MIN_ROUNDS_PER_GAME, clampedRounds - 1))}
                    className="w-7 h-7 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 flex items-center justify-center text-slate-200 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={MIN_ROUNDS_PER_GAME}
                    max={effectiveMaxRounds}
                    value={clampedRounds}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) {
                        setRoundsCount(
                          Math.max(MIN_ROUNDS_PER_GAME, Math.min(effectiveMaxRounds, val)),
                        );
                      }
                    }}
                    className="w-12 rounded-lg border border-slate-700/80 bg-slate-900 py-1 text-center font-mono text-sm font-bold text-white focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isLoadingLocations || clampedRounds >= effectiveMaxRounds}
                    onClick={() => setRoundsCount(Math.min(effectiveMaxRounds, clampedRounds + 1))}
                    className="w-7 h-7 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 flex items-center justify-center text-slate-200 cursor-pointer"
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
                    {isLoadingLocations ? '—' : `${formatScore(clampedRounds * maxRoundScore)} b.`}
                  </p>
                </div>
              </div>
            </div>

            {/* Mód hry (Klasik / Rychlík) */}
            <div className="space-y-2">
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
                        onClick={() => setGameMode(option.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setGameMode(option.value);
                          }
                        }}
                        className={`rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected
                            ? option.value === 'speed'
                              ? 'border-amber-400 bg-amber-500/15 text-white'
                              : 'border-emerald-400 bg-emerald-500/15 text-white'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center text-emerald-400">
                            {option.value === 'speed' ? (
                              <Zap className="w-4 h-4 text-amber-400" />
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
                          onMouseEnter={() => setOpenHintMode(option.value)}
                          onMouseLeave={() =>
                            setOpenHintMode((prev) => (prev === option.value ? null : prev))
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenHintMode((prev) => (prev === option.value ? null : option.value));
                          }}
                          className="p-1.5 rounded-full text-slate-400 hover:text-white cursor-pointer"
                        >
                          <HelpCircle className="w-4 h-4" />
                        </button>
                      </div>
                      {isHintOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-300 shadow-2xl">
                          {option.tooltip}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Časový limit (pouze 30 s / 60 s / 2 min) */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                Společný časový limit na kolo (max 2 min)
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {MULTIPLAYER_TIME_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTimeLimitSeconds(opt.value)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                      timeLimitSeconds === opt.value
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <p className="font-mono text-sm font-bold">{opt.label}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{opt.hint}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Filtry lokací */}
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-sky-400" />
                  Filtry lokací
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_GAME_FILTERS)}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-sky-300 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Vymazat filtry
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ENVIRONMENT_OPTIONS.map(({ value, label, Icon }) => {
                  const isActive = filters.environments.includes(value);
                  const nextEnvs = isActive
                    ? filters.environments.filter((i) => i !== value)
                    : [...filters.environments, value];
                  const projected = projectCount({ ...filters, environments: nextEnvs });
                  const disabled = !isLoadingLocations && projected < clampedRounds;
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleEnvironment(value)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        isActive
                          ? 'border-sky-400 bg-sky-500/15 text-sky-200 cursor-pointer'
                          : disabled
                            ? 'border-slate-800/60 bg-slate-950/40 text-slate-600 cursor-not-allowed'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white cursor-pointer'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={filters.regionName ?? ''}
                  onChange={(e) => {
                    const next = { ...filters, regionName: e.target.value || null };
                    if (canApplyFilters(next)) setFilters(next);
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="">Všechny kraje</option>
                  {availableRegions.map((name) => {
                    const projected = projectCount({ ...filters, regionName: name });
                    const disabled =
                      !isLoadingLocations &&
                      projected < clampedRounds &&
                      filters.regionName !== name;
                    return (
                      <option key={name} value={name} disabled={disabled}>
                        {name} ({projected})
                      </option>
                    );
                  })}
                </select>

                <select
                  value={filters.difficulty ?? ''}
                  onChange={(e) => {
                    const next = {
                      ...filters,
                      difficulty: e.target.value ? (e.target.value as LocationDifficulty) : null,
                    };
                    if (canApplyFilters(next)) setFilters(next);
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  {DIFFICULTY_OPTIONS.map((opt) => {
                    const nextDiff = opt.value ? (opt.value as LocationDifficulty) : null;
                    const projected = projectCount({ ...filters, difficulty: nextDiff });
                    const disabled =
                      Boolean(nextDiff) &&
                      !isLoadingLocations &&
                      projected < clampedRounds &&
                      filters.difficulty !== nextDiff;
                    return (
                      <option key={opt.label} value={opt.value} disabled={disabled}>
                        {nextDiff ? `${opt.label} (${projected})` : opt.label}
                      </option>
                    );
                  })}
                </select>
              </div>

              <label
                className={`flex items-center justify-between gap-3 pt-1 select-none ${
                  canToggleInhabited ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <span className="text-xs text-slate-300">
                  Vynechat odlehlá neobydlená místa
                </span>
                <input
                  type="checkbox"
                  disabled={!canToggleInhabited}
                  checked={filters.onlyInhabited}
                  onChange={(e) => {
                    const next = { ...filters, onlyInhabited: e.target.checked };
                    if (canApplyFilters(next)) setFilters(next);
                  }}
                  className="h-4 w-4 rounded accent-sky-500 cursor-pointer"
                />
              </label>

              {sortedTagEntries.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                      <Tag className="w-3 h-3 text-sky-400" />
                      Tagy
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => handleTagModeChange('or')}
                        className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                          filters.tagMode === 'or'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/35'
                            : 'text-slate-400 border border-transparent'
                        }`}
                      >
                        OR
                      </button>
                      <button
                        type="button"
                        disabled={!canSwitchToAnd}
                        onClick={() => handleTagModeChange('and')}
                        className={`rounded-md px-2 py-0.5 font-semibold ${
                          filters.tagMode === 'and'
                            ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35 cursor-pointer'
                            : !canSwitchToAnd
                              ? 'text-slate-600 border border-transparent cursor-not-allowed'
                              : 'text-slate-400 border border-transparent cursor-pointer'
                        }`}
                      >
                        AND
                      </button>
                    </div>
                  </div>

                  <TagLogicSummary selectedTags={selectedTagObjects} tagMode={filters.tagMode} />

                  <div className="flex flex-wrap gap-1.5">
                    {sortedTagEntries.map(({ tag, isSelected, projected, displayCount }) => {
                      const isDisabled =
                        !isLoadingLocations &&
                        (displayCount === 0 || projected < clampedRounds) &&
                        !isSelected;
                      const isLocked =
                        !isLoadingLocations && isSelected && projected < clampedRounds;
                      return (
                        <button
                          key={tag.slug}
                          type="button"
                          disabled={isDisabled || isLocked}
                          onClick={() => toggleTag(tag.slug)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                            isSelected
                              ? 'border-sky-400 bg-sky-500/20 text-sky-200 cursor-pointer'
                              : isDisabled
                                ? 'border-slate-800/60 bg-slate-950/40 text-slate-600 cursor-not-allowed'
                                : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white cursor-pointer'
                          }`}
                        >
                          <span>{tag.label}</span>
                          <span className="font-mono text-[10px] opacity-75">{displayCount}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="pt-2 border-t border-slate-800/80 text-xs text-slate-400">
                Odpovídá <strong className="font-mono text-sky-300">{matchingLocations.length}</strong>{' '}
                z{'\u00A0'}<span className="font-mono text-slate-300">{allLocations.length}</span> lokací
              </p>
            </div>

            <button
              type="button"
              disabled={isLoadingLocations || matchingLocations.length < clampedRounds}
              onClick={() => setStep('identity')}
              className="w-full py-3.5 px-6 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 cursor-pointer"
            >
              Pokračovat k{'\u00A0'}přezdívce a{'\u00A0'}vytvoření místnosti
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreateRoom(e)} className="p-6 sm:p-8 space-y-6">
            {/* Volba role hosta: Hráč vs. Nehrající moderátor */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Chceš v{'\u00A0'}místnosti také hrát?
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setHostIsModeratorOnly(false)}
                  className={`rounded-xl border p-4 text-left transition-all cursor-pointer space-y-1.5 ${
                    !hostIsModeratorOnly
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <User className="w-4 h-4 text-sky-400" />
                    Hraju s{'\u00A0'}ostatními
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Hádáš lokace, sbíráš body do tabulky a{'\u00A0'}zároveň spouštíš a{'\u00A0'}posouváš kola.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setHostIsModeratorOnly(true)}
                  className={`rounded-xl border p-4 text-left transition-all cursor-pointer space-y-1.5 ${
                    hostIsModeratorOnly
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Presentation className="w-4 h-4 text-emerald-400" />
                    Jen moderuji (učitel / projektor)
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Nehádáš a{'\u00A0'}nejsi v{'\u00A0'}žebříčku – vidíš živě, kdo už potvrdil, řídíš kola a{'\u00A0'}promítáš
                    výsledky.
                  </p>
                </button>
              </div>
            </div>

            {/* Přezdívka (pouze pokud host také hraje) */}
            {!hostIsModeratorOnly && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Tvá přezdívka pro tuto hru (min. {MIN_NICKNAME_LENGTH} znaky)
                  </label>
                  <button
                    type="button"
                    onClick={() => setNickname(generateRandomCzechNickname([nickname]))}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    Jiná přezdívka
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={MIN_NICKNAME_LENGTH}
                  maxLength={MAX_NICKNAME_LENGTH}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  onFocus={(e) => e.currentTarget.select()}
                  onMouseUp={(e) => {
                    // V Chrome zabrání zrušení výběru při kliknutí myší po focusu
                    if (e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === e.currentTarget.value.length) {
                      e.preventDefault();
                    }
                  }}
                  placeholder="Zadej svou přezdívku…"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base font-semibold text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Můžeš nechat předvyplněnou, nebo do pole kliknout a{'\u00A0'}rovnou napsat vlastní.
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={
                isCreating || (!hostIsModeratorOnly && nickname.trim().length < MIN_NICKNAME_LENGTH)
              }
              className="w-full py-3.5 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-extrabold text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/20 cursor-pointer"
            >
              {isCreating ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Vytvářím místnost…
                </>
              ) : (
                <>
                  Založit místnost a{'\u00A0'}získat kód
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
