import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getMaxRoundScore, getRegionConfig } from '../config/regions';
import { ensureSignedInUser } from '../lib/firebase';
import {
  advanceMultiplayerRound,
  endMultiplayerRound,
  kickPlayerFromRoom,
  startMultiplayerGame,
  startNextGameInRoom,
  submitPlayerRoundGuess,
  subscribeToGameGuesses,
  subscribeToRoom,
  subscribeToRoomPlayers,
} from '../services/multiplayerRepository';
import type { GameLocation, LatLng } from '../types/game';
import type {
  LeaderboardRow,
  MultiplayerRoom,
  PlayerRoundGuess,
  RoomPlayer,
  RoomSettings,
} from '../types/multiplayer';
import { calculateDistanceKm, calculateScore, calculateSpeedBonus } from '../utils/geo';

export function useMultiplayerRoom(roomCode: string) {
  const [myUid, setMyUid] = useState<string | null>(null);
  const [room, setRoom] = useState<MultiplayerRoom | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [gameGuesses, setGameGuesses] = useState<PlayerRoundGuess[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roomNotFound, setRoomNotFound] = useState(false);

  // Lokální rozpracovaný špendlík aktuálního hráče během kola (0 zápisů do Firestore při klikání)
  const [localGuess, setLocalGuess] = useState<LatLng | null>(null);
  const [isSubmittingGuess, setIsSubmittingGuess] = useState(false);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);

  // Lokální čas startu kola pro plynulý výpočet času a ochranu proti posunutým hodinám
  const localRoundAnchorRef = useRef<{ key: string; startedAtMs: number; endsAtMs: number } | null>(
    null,
  );
  const hasSubmittedThisRoundRef = useRef<string | null>(null);
  const hasEndedRoundAsHostRef = useRef<string | null>(null);

  // 1. Zajistí přihlášení (zachová admina, jinak Anonymous Auth)
  useEffect(() => {
    let cancelled = false;
    ensureSignedInUser()
      .then((user) => {
        if (!cancelled) setMyUid(user.uid);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Nepodařilo se přihlásit k Firebase.');
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Odběr dokumentu místnosti a hráčů v reálném čase
  useEffect(() => {
    if (!myUid || !roomCode) return;

    setIsLoading(true);
    setRoomNotFound(false);
    setError(null);

    const unsubRoom = subscribeToRoom(
      roomCode,
      (nextRoom) => {
        setRoom(nextRoom);
        setRoomNotFound(nextRoom === null);
        setIsLoading(false);
      },
      (err) => {
        setError(err.message);
        setIsLoading(false);
      },
    );

    const unsubPlayers = subscribeToRoomPlayers(
      roomCode,
      (nextPlayers) => setPlayers(nextPlayers),
      (err) => setError(err.message),
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [myUid, roomCode]);

  // 3. Odběr tipů pro aktuální `gameNumber`
  const activeGameNumber = room?.gameNumber ?? null;
  useEffect(() => {
    if (!myUid || !roomCode || activeGameNumber === null) return;

    const unsubGuesses = subscribeToGameGuesses(
      roomCode,
      activeGameNumber,
      (nextGuesses) => setGameGuesses(nextGuesses),
      (err) => setError(err.message),
    );

    return () => unsubGuesses();
  }, [myUid, roomCode, activeGameNumber]);

  const region = useMemo(
    () => getRegionConfig(room?.settings.regionCode ?? 'CZ'),
    [room?.settings.regionCode],
  );

  const isHost = Boolean(room && myUid && room.hostUid === myUid);
  const isModeratorOnly = Boolean(isHost && room?.hostIsModeratorOnly);
  const myPlayer = useMemo(
    () => (myUid ? players.find((p) => p.uid === myUid) ?? null : null),
    [players, myUid],
  );

  const currentLocation = room ? room.roundLocations[room.currentRoundIndex] ?? null : null;
  const totalRounds = room?.roundLocations.length ?? 0;
  const maxRoundScore = room ? getMaxRoundScore(region, room.settings.gameMode) : region.maxScore;
  const maxPossibleScore = totalRounds * maxRoundScore;

  const roundKey = room ? `${room.gameNumber}_${room.currentRoundIndex}` : '';

  const currentRoundGuesses = useMemo(() => {
    if (!room) return [];
    return gameGuesses.filter((g) => g.roundIndex === room.currentRoundIndex);
  }, [gameGuesses, room]);

  const myCurrentRoundGuess = useMemo(() => {
    if (!myUid) return null;
    return currentRoundGuesses.find((g) => g.uid === myUid) ?? null;
  }, [currentRoundGuesses, myUid]);

  const confirmedCount = useMemo(() => {
    const activePlayerUids = new Set(players.map((p) => p.uid));
    return currentRoundGuesses.filter((g) => g.confirmed && activePlayerUids.has(g.uid)).length;
  }, [currentRoundGuesses, players]);

  // Reset lokálního špendlíku při novém kole
  useEffect(() => {
    setLocalGuess(null);
    setIsSubmittingGuess(false);
  }, [roundKey]);

  // Synchronizovaný časovač pro aktuální kolo
  useEffect(() => {
    if (!room || room.phase !== 'playing') {
      setTimeLeftSeconds(null);
      return;
    }

    const limitMs = room.settings.timeLimitSeconds * 1000;
    const nowMs = Date.now();

    if (!localRoundAnchorRef.current || localRoundAnchorRef.current.key !== roundKey) {
      let endsAtMs = room.roundEndsAtMs ?? nowMs + limitMs;
      // Ochrana proti posunutým hodinám klienta (pokud rozdíl > limit + 3 s, ukotvíme lokálně)
      if (endsAtMs - nowMs > limitMs + 3000) {
        endsAtMs = nowMs + limitMs;
      }
      const startedAtMs = endsAtMs - limitMs;
      localRoundAnchorRef.current = { key: roundKey, startedAtMs, endsAtMs };
    }

    const updateTick = () => {
      const anchor = localRoundAnchorRef.current;
      if (!anchor) return;
      const remainingMs = Math.max(0, anchor.endsAtMs - Date.now());
      setTimeLeftSeconds(Math.ceil(remainingMs / 1000));
    };

    updateTick();
    const timerId = window.setInterval(updateTick, 250);
    return () => window.clearInterval(timerId);
  }, [room?.phase, room?.roundEndsAtMs, room?.settings.timeLimitSeconds, roundKey]);

  // Odeslání tipu hráče (buď ruční potvrzení, nebo automatický draft na konci času)
  const submitMyGuess = useCallback(
    async (options: { confirmed: boolean; timedOut: boolean; coordsOverride?: LatLng | null }) => {
      if (!room || !myPlayer || !currentLocation || isModeratorOnly) return;
      if (hasSubmittedThisRoundRef.current === roundKey) return;

      const guessCoords =
        options.coordsOverride !== undefined ? options.coordsOverride : localGuess;

      if (options.confirmed && !guessCoords) return;

      hasSubmittedThisRoundRef.current = roundKey;
      setIsSubmittingGuess(true);

      const anchor = localRoundAnchorRef.current;
      const rawElapsed = anchor
        ? Math.max(0, (Date.now() - anchor.startedAtMs) / 1000)
        : room.settings.timeLimitSeconds;

      const elapsedSeconds = options.timedOut
        ? room.settings.timeLimitSeconds
        : Number(Math.min(room.settings.timeLimitSeconds, rawElapsed).toFixed(1));

      let distanceKm: number | null = null;
      let distanceScore = 0;
      let timeBonus = 0;

      if (guessCoords) {
        distanceKm = calculateDistanceKm(guessCoords, currentLocation);
        distanceScore = calculateScore(distanceKm, region);
        timeBonus = calculateSpeedBonus(
          room.settings.gameMode,
          rawElapsed,
          room.settings.timeLimitSeconds,
          options.timedOut,
        );
      }

      try {
        await submitPlayerRoundGuess(room.code, {
          gameNumber: room.gameNumber,
          roundIndex: room.currentRoundIndex,
          uid: myPlayer.uid,
          nickname: myPlayer.nickname,
          guess: guessCoords,
          confirmed: options.confirmed,
          timedOut: options.timedOut,
          distanceKm,
          distanceScore,
          timeBonus,
          score: distanceScore + timeBonus,
          elapsedSeconds,
        });
      } catch (err) {
        hasSubmittedThisRoundRef.current = null;
        setError(err instanceof Error ? err.message : 'Nepodařilo se odeslat tip.');
      } finally {
        setIsSubmittingGuess(false);
      }
    },
    [room, myPlayer, currentLocation, isModeratorOnly, roundKey, localGuess, region],
  );

  // Automatické odeslání aktuálního (i nepotvrzeného) špendlíku při vypršení času na 0
  useEffect(() => {
    if (
      !room ||
      room.phase !== 'playing' ||
      isModeratorOnly ||
      !myPlayer ||
      myCurrentRoundGuess ||
      timeLeftSeconds !== 0
    ) {
      return;
    }

    void submitMyGuess({ confirmed: false, timedOut: true });
  }, [room, isModeratorOnly, myPlayer, myCurrentRoundGuess, timeLeftSeconds, submitMyGuess]);

  // Pokud host ukončí kolo předčasně (nouzové tlačítko) a hráč měl umístěný špendlík, ještě ho dopíše
  useEffect(() => {
    if (
      !room ||
      room.phase !== 'result' ||
      isModeratorOnly ||
      !myPlayer ||
      myCurrentRoundGuess ||
      !localGuess ||
      hasSubmittedThisRoundRef.current === roundKey
    ) {
      return;
    }

    void submitMyGuess({ confirmed: false, timedOut: true });
  }, [room, isModeratorOnly, myPlayer, myCurrentRoundGuess, localGuess, roundKey, submitMyGuess]);

  // HOST: Automatické ukončení kola, jakmile VŠICHNI aktivní hráči potvrdili svůj tip
  useEffect(() => {
    if (!room || !isHost || room.phase !== 'playing') return;
    if (players.length === 0) return;
    if (confirmedCount < players.length) return;
    if (hasEndedRoundAsHostRef.current === roundKey) return;

    const timerId = window.setTimeout(() => {
      if (hasEndedRoundAsHostRef.current === roundKey) return;
      hasEndedRoundAsHostRef.current = roundKey;
      void endMultiplayerRound(room.code);
    }, 450);

    return () => window.clearTimeout(timerId);
  }, [room, isHost, players.length, confirmedCount, roundKey]);

  // HOST: Automatické ukončení kola po vypršení časového limitu (s 1,8s rezervou pro doběhnutí draft tipů)
  useEffect(() => {
    if (!room || !isHost || room.phase !== 'playing') return;
    if (timeLeftSeconds !== 0) return;
    if (hasEndedRoundAsHostRef.current === roundKey) return;

    const timerId = window.setTimeout(() => {
      if (hasEndedRoundAsHostRef.current === roundKey) return;
      hasEndedRoundAsHostRef.current = roundKey;
      void endMultiplayerRound(room.code);
    }, 1800);

    return () => window.clearTimeout(timerId);
  }, [room, isHost, timeLeftSeconds, roundKey]);

  // Souhrnné pořadí napříč všemi koly aktuální hry (seřazeno podle celkového skóre)
  const leaderboard: LeaderboardRow[] = useMemo(() => {
    if (!room) return [];

    const rows = players.map((player) => {
      const playerGuesses = gameGuesses.filter((g) => g.uid === player.uid);
      const totalScore = playerGuesses.reduce((sum, g) => sum + g.score, 0);
      const totalDistanceScore = playerGuesses.reduce((sum, g) => sum + g.distanceScore, 0);
      const totalTimeBonus = playerGuesses.reduce((sum, g) => sum + g.timeBonus, 0);

      const guessedWithDistance = playerGuesses.filter((g) => g.distanceKm !== null);
      const averageDistanceKm =
        guessedWithDistance.length > 0
          ? guessedWithDistance.reduce((sum, g) => sum + (g.distanceKm ?? 0), 0) /
            guessedWithDistance.length
          : null;

      const currentRoundGuess =
        playerGuesses.find((g) => g.roundIndex === room.currentRoundIndex) ?? null;

      return {
        rank: 1,
        uid: player.uid,
        nickname: player.nickname,
        color: player.color,
        isHost: player.isHost,
        totalScore,
        totalDistanceScore,
        totalTimeBonus,
        roundsGuessed: guessedWithDistance.length,
        averageDistanceKm,
        currentRoundGuess,
      };
    });

    rows.sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (a.averageDistanceKm !== null && b.averageDistanceKm !== null) {
        return a.averageDistanceKm - b.averageDistanceKm;
      }
      return a.nickname.localeCompare(b.nickname, 'cs');
    });

    return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
  }, [room, players, gameGuesses]);

  // Akce hosta
  const hostStartGame = useCallback(async () => {
    if (!room || !isHost) return;
    await startMultiplayerGame(room.code, room.settings.timeLimitSeconds);
  }, [room, isHost]);

  const hostForceEndRound = useCallback(async () => {
    if (!room || !isHost || room.phase !== 'playing') return;
    hasEndedRoundAsHostRef.current = roundKey;
    await endMultiplayerRound(room.code);
  }, [room, isHost, roundKey]);

  const hostNextRound = useCallback(async () => {
    if (!room || !isHost || room.phase !== 'result') return;
    await advanceMultiplayerRound(
      room.code,
      room.currentRoundIndex + 1,
      room.roundLocations.length,
      room.settings.timeLimitSeconds,
    );
  }, [room, isHost]);

  const hostKickPlayer = useCallback(
    async (playerUid: string) => {
      if (!room || !isHost || playerUid === room.hostUid) return;
      await kickPlayerFromRoom(room.code, playerUid);
    },
    [room, isHost],
  );

  const hostStartNewGameInRoom = useCallback(
    async (filteredPool: GameLocation[], nextSettings?: RoomSettings, startImmediately = true) => {
      if (!room || !isHost) return;
      await startNextGameInRoom({
        code: room.code,
        nextGameNumber: room.gameNumber + 1,
        settings: nextSettings ?? room.settings,
        filteredPool,
        startImmediately,
      });
    },
    [room, isHost],
  );

  return {
    myUid,
    room,
    players,
    gameGuesses,
    currentRoundGuesses,
    myPlayer,
    myCurrentRoundGuess,
    isHost,
    isModeratorOnly,
    isLoading,
    error,
    roomNotFound,
    region,
    currentLocation,
    totalRounds,
    maxRoundScore,
    maxPossibleScore,
    confirmedCount,
    timeLeftSeconds,
    localGuess,
    setLocalGuess,
    isSubmittingGuess,
    leaderboard,
    confirmMyGuess: () => submitMyGuess({ confirmed: true, timedOut: false }),
    hostStartGame,
    hostForceEndRound,
    hostNextRound,
    hostKickPlayer,
    hostStartNewGameInRoom,
  };
}
