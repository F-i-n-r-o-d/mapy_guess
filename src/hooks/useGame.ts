import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_REGION_CODE,
  DEFAULT_TIME_LIMIT_SECONDS,
  getRegionConfig,
  ROUNDS_PER_GAME,
} from '../config/regions';
import { filterLocations, filterLocationsWithoutTags } from '../services/locationsRepository';
import {
  DEFAULT_GAME_FILTERS,
  type GameFilters,
  type GameLocation,
  type GamePhase,
  type LatLng,
  type RegionCode,
  type RoundResult,
  type TimeLimitSeconds,
} from '../types/game';
import { calculateDistanceKm, calculateScore } from '../utils/geo';

/**
 * Náhodně zamíchá pool lokací (Fisher–Yates) a vybere požadovaný počet kol.
 */
function pickRoundLocations(pool: GameLocation[], count: number): GameLocation[] {
  const shuffled = [...pool];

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

  const [filters, setFilters] = useState<GameFilters>(DEFAULT_GAME_FILTERS);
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

  const baseFilteredLocations = useMemo(
    () => filterLocationsWithoutTags(availableLocations, filters),
    [availableLocations, filters],
  );

  const filteredLocations = useMemo(
    () => filterLocations(availableLocations, filters),
    [availableLocations, filters],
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

  const totalScore = useMemo(
    () => results.reduce((sum, item) => sum + item.score, 0),
    [results],
  );

  const maxPossibleScore = totalRounds * region.maxScore;
  const lastResult = results.length > 0 ? results[results.length - 1] : null;

  const finalizeRound = useCallback(
    (timedOut: boolean) => {
      if (phase !== 'playing' || !currentLocation) return;

      let distanceKm: number | null = null;
      let score = 0;

      if (currentGuess) {
        distanceKm = calculateDistanceKm(currentGuess, currentLocation);
        score = calculateScore(distanceKm, region);
      }

      const roundResult: RoundResult = {
        roundNumber: roundIndex + 1,
        location: currentLocation,
        guess: currentGuess,
        distanceKm,
        score,
        timedOut,
      };

      setResults((prev) => [...prev, roundResult]);
      setPhase('result');
    },
    [phase, currentLocation, currentGuess, region, roundIndex],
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
      if (filteredLocations.length === 0) return;

      const activeLimit = overrideTimeLimit !== undefined ? overrideTimeLimit : timeLimitSeconds;
      if (overrideTimeLimit !== undefined) {
        setTimeLimitSeconds(overrideTimeLimit);
      }

      setLocations(pickRoundLocations(filteredLocations, ROUNDS_PER_GAME));
      setRoundIndex(0);
      setCurrentGuess(null);
      setResults([]);
      setTimeLeftSeconds(activeLimit);
      setPhase('playing');
    },
    [filteredLocations, timeLimitSeconds],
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
