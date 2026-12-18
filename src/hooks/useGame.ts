import { useCallback, useEffect, useMemo, useState } from 'react';
import rawLocations from '../data/locations.json';
import {
  DEFAULT_REGION_CODE,
  DEFAULT_TIME_LIMIT_SECONDS,
  getRegionConfig,
  ROUNDS_PER_GAME,
} from '../config/regions';
import type {
  GameLocation,
  GamePhase,
  LatLng,
  RegionCode,
  RoundResult,
  TimeLimitSeconds,
} from '../types/game';
import { calculateDistanceKm, calculateScore } from '../utils/geo';

const ALL_LOCATIONS: GameLocation[] = rawLocations as GameLocation[];

/**
 * Náhodně zamíchá lokace daného regionu (Fisher–Yates) a vybere požadovaný počet kol.
 */
function pickRoundLocations(regionCode: RegionCode, count: number): GameLocation[] {
  const pool = ALL_LOCATIONS.filter((loc) => loc.countryCode === regionCode);
  const shuffled = [...pool];

  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, Math.min(count, shuffled.length));
}

export function useGame(regionCode: RegionCode = DEFAULT_REGION_CODE) {
  const region = useMemo(() => getRegionConfig(regionCode), [regionCode]);

  const [locations, setLocations] = useState<GameLocation[]>(() =>
    pickRoundLocations(regionCode, ROUNDS_PER_GAME),
  );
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
      const activeLimit = overrideTimeLimit !== undefined ? overrideTimeLimit : timeLimitSeconds;
      if (overrideTimeLimit !== undefined) {
        setTimeLimitSeconds(overrideTimeLimit);
      }

      setLocations(pickRoundLocations(regionCode, ROUNDS_PER_GAME));
      setRoundIndex(0);
      setCurrentGuess(null);
      setResults([]);
      setTimeLeftSeconds(activeLimit);
      setPhase('playing');
    },
    [regionCode, timeLimitSeconds],
  );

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
