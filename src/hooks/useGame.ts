import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_GAME_MODE,
  DEFAULT_REGION_CODE,
  DEFAULT_ROUNDS_PER_GAME,
  DEFAULT_TIME_LIMIT_SECONDS,
  getMaxRoundScore,
  getRegionConfig,
  MAX_ROUNDS_PER_GAME,
  MIN_ROUNDS_PER_GAME,
} from '../config/regions';
import { filterLocations, filterLocationsWithoutTags } from '../services/locationsRepository';
import {
  DEFAULT_GAME_FILTERS,
  type GameFilters,
  type GameLocation,
  type GameMode,
  type GamePhase,
  type LatLng,
  type RegionCode,
  type RoundResult,
  type TimeLimitSeconds,
} from '../types/game';
import { calculateDistanceKm, calculateScore, calculateSpeedBonus } from '../utils/geo';

/**
 * Deduplikuje lokace podle ID a pomocí Fisher–Yates vybere náhodnou sadu `count` unikátních lokací
 * tak, aby se v rámci jedné hry žádná lokace nemohla opakovat.
 */
function pickUniqueRoundLocations(pool: GameLocation[], count: number): GameLocation[] {
  const uniqueById = new Map<string, GameLocation>();
  for (const loc of pool) {
    if (!uniqueById.has(loc.id)) {
      uniqueById.set(loc.id, loc);
    }
  }

  const shuffled = Array.from(uniqueById.values());
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, Math.min(count, shuffled.length));
}

export function useGame(
  availableLocations: GameLocation[],
  regionCode: RegionCode = DEFAULT_REGION_CODE,
) {
  const region = useMemo(() => getRegionConfig(regionCode), [regionCode]);

  const [gameMode, setGameMode] = useState<GameMode>(DEFAULT_GAME_MODE);
  const [filters, setFilters] = useState<GameFilters>(DEFAULT_GAME_FILTERS);
  const [roundsCount, setRoundsCount] = useState<number>(DEFAULT_ROUNDS_PER_GAME);
  const [locations, setLocations] = useState<GameLocation[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [phase, setPhase] = useState<GamePhase>('start');
  const [timeLimitSeconds, setTimeLimitSeconds] = useState<TimeLimitSeconds>(
    DEFAULT_TIME_LIMIT_SECONDS,
  );
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(
    DEFAULT_TIME_LIMIT_SECONDS,
  );
  const [currentGuess, setCurrentGuess] = useState<LatLng | null>(null);
  const [results, setResults] = useState<RoundResult[]>([]);

  // Přesný timestamp startu aktuálního kola pro plynulý výpočet bonusu v módu Rychlík
  const roundStartedAtRef = useRef<number>(Date.now());

  const baseFilteredLocations = useMemo(
    () => filterLocationsWithoutTags(availableLocations, filters),
    [availableLocations, filters],
  );

  const filteredLocations = useMemo(
    () => filterLocations(availableLocations, filters),
    [availableLocations, filters],
  );

  // Pokud má celá databáze méně lokací než aktuálně zvolený počet kol, bezpečně hodnotu snížíme
  const maxSelectableRounds = Math.min(MAX_ROUNDS_PER_GAME, filteredLocations.length);

  useEffect(() => {
    if (filteredLocations.length > 0 && roundsCount > maxSelectableRounds) {
      setRoundsCount(Math.max(MIN_ROUNDS_PER_GAME, maxSelectableRounds));
    }
  }, [filteredLocations.length, maxSelectableRounds, roundsCount]);

  const updateRoundsCount = useCallback(
    (nextValue: number) => {
      if (Number.isNaN(nextValue)) return;
      const upperBound = Math.max(MIN_ROUNDS_PER_GAME, maxSelectableRounds);
      const clamped = Math.max(MIN_ROUNDS_PER_GAME, Math.min(upperBound, Math.round(nextValue)));
      setRoundsCount(clamped);
    },
    [maxSelectableRounds],
  );

  // Počet odpovídajících lokací pro každý tag při aktuálních ostatních filtrech (pro fasetové disable)
  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const loc of baseFilteredLocations) {
      for (const slug of loc.tags) {
        counts[slug] = (counts[slug] ?? 0) + 1;
      }
    }
    return counts;
  }, [baseFilteredLocations]);

  const availableRegions = useMemo(() => {
    const unique = new Set(availableLocations.map((loc) => loc.regionName));
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'cs'));
  }, [availableLocations]);

  const currentLocation = locations[roundIndex];
  const totalRounds = locations.length;
  const currentRoundNumber = roundIndex + 1;
  const maxRoundScore = getMaxRoundScore(region, gameMode);

  const totalScore = useMemo(
    () => results.reduce((sum, item) => sum + item.score, 0),
    [results],
  );

  const maxPossibleScore = totalRounds * maxRoundScore;
  const lastResult = results.length > 0 ? results[results.length - 1] : null;

  const finalizeRound = useCallback(
    (timedOut: boolean) => {
      if (phase !== 'playing' || !currentLocation) return;

      const rawElapsedSeconds = Math.max(0, (Date.now() - roundStartedAtRef.current) / 1000);
      const elapsedSeconds =
        timedOut && timeLimitSeconds !== null
          ? timeLimitSeconds
          : Number(rawElapsedSeconds.toFixed(1));

      let distanceKm: number | null = null;
      let distanceScore = 0;
      let timeBonus = 0;

      if (currentGuess) {
        distanceKm = calculateDistanceKm(currentGuess, currentLocation);
        distanceScore = calculateScore(distanceKm, region);
        timeBonus = calculateSpeedBonus(gameMode, rawElapsedSeconds, timeLimitSeconds, timedOut);
      }

      const roundResult: RoundResult = {
        roundNumber: roundIndex + 1,
        location: currentLocation,
        guess: currentGuess,
        distanceKm,
        distanceScore,
        timeBonus,
        score: distanceScore + timeBonus,
        elapsedSeconds,
        timedOut,
      };

      setResults((prev) => [...prev, roundResult]);
      setPhase('result');
    },
    [phase, currentLocation, currentGuess, region, roundIndex, gameMode, timeLimitSeconds],
  );

  // Odpočet času během aktivního kola
  useEffect(() => {
    if (phase !== 'playing' || timeLimitSeconds === null) return;

    const timerId = window.setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev === null || prev <= 0) return 0;
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [phase, timeLimitSeconds, roundIndex]);

  // Automatické ukončení kola při vypršení časového limitu
  useEffect(() => {
    if (phase === 'playing' && timeLimitSeconds !== null && timeLeftSeconds === 0) {
      finalizeRound(true);
    }
  }, [phase, timeLimitSeconds, timeLeftSeconds, finalizeRound]);

  const startGame = useCallback(
    (overrideTimeLimit?: TimeLimitSeconds) => {
      if (filteredLocations.length < roundsCount || filteredLocations.length === 0) return;

      const activeLimit = overrideTimeLimit !== undefined ? overrideTimeLimit : timeLimitSeconds;
      if (overrideTimeLimit !== undefined) {
        setTimeLimitSeconds(overrideTimeLimit);
      }

      const targetRounds = Math.min(roundsCount, filteredLocations.length, MAX_ROUNDS_PER_GAME);
      setLocations(pickUniqueRoundLocations(filteredLocations, targetRounds));
      setRoundIndex(0);
      setCurrentGuess(null);
      setResults([]);
      setTimeLeftSeconds(activeLimit);
      roundStartedAtRef.current = Date.now();
      setPhase('playing');
    },
    [filteredLocations, roundsCount, timeLimitSeconds],
  );

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_GAME_FILTERS);
  }, []);

  const placeGuess = useCallback(
    (coords: LatLng) => {
      if (phase !== 'playing') return;
      setCurrentGuess(coords);
    },
    [phase],
  );

  const submitGuess = useCallback(() => {
    if (!currentGuess) return;
    finalizeRound(false);
  }, [currentGuess, finalizeRound]);

  const nextRound = useCallback(() => {
    if (phase !== 'result') return;

    if (roundIndex + 1 < totalRounds) {
      setRoundIndex((prev) => prev + 1);
      setCurrentGuess(null);
      setTimeLeftSeconds(timeLimitSeconds);
      roundStartedAtRef.current = Date.now();
      setPhase('playing');
    } else {
      setPhase('summary');
    }
  }, [phase, roundIndex, totalRounds, timeLimitSeconds]);

  const restartGame = useCallback(() => {
    startGame();
  }, [startGame]);

  const goToStart = useCallback(() => {
    setPhase('start');
  }, []);

  return {
    region,
    gameMode,
    setGameMode,
    maxRoundScore,
    roundsCount,
    maxSelectableRounds,
    updateRoundsCount,
    phase,
    filters,
    setFilters,
    resetFilters,
    filteredLocations,
    tagCounts,
    availableRegions,
    timeLimitSeconds,
    timeLeftSeconds,
    setTimeLimitSeconds,
    currentLocation,
    currentRoundNumber,
    totalRounds,
    currentGuess,
    results,
    lastResult,
    totalScore,
    maxPossibleScore,
    startGame,
    placeGuess,
    submitGuess,
    nextRound,
    restartGame,
    goToStart,
  };
}
