import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FastForward,
  Loader2,
  Users,
} from 'lucide-react';
import { env } from '../../config/env';
import { useMultiplayerRoom } from '../../hooks/useMultiplayerRoom';
import { filterLocations } from '../../services/locationsRepository';
import type { GameLocation } from '../../types/game';
import { CountdownOverlay } from '../CountdownOverlay';
import { GameHud } from '../GameHud';
import { GuessMap } from '../GuessMap';
import { StreetViewCanvas } from '../StreetViewCanvas';
import { MultiplayerJoinScreen } from './MultiplayerJoinScreen';
import { MultiplayerLobby } from './MultiplayerLobby';
import { MultiplayerModeratorView } from './MultiplayerModeratorView';
import { MultiplayerRoundResult } from './MultiplayerRoundResult';
import { MultiplayerSummary } from './MultiplayerSummary';

interface MultiplayerRoomContainerProps {
  roomCode: string;
  allLocations: GameLocation[];
  onLeaveToHome: () => void;
}

export function MultiplayerRoomContainer({
  roomCode,
  allLocations,
  onLeaveToHome,
}: MultiplayerRoomContainerProps) {
  const {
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
    maxPossibleScore,
    confirmedCount,
    timeLeftSeconds,
    localGuess,
    setLocalGuess,
    isSubmittingGuess,
    leaderboard,
    confirmMyGuess,
    hostStartGame,
    hostForceEndRound,
    hostNextRound,
    hostKickPlayer,
    hostStartNewGameInRoom,
  } = useMultiplayerRoom(roomCode);

  const myTotalScore = useMemo(() => {
    if (!myUid) return 0;
    return leaderboard.find((row) => row.uid === myUid)?.totalScore ?? 0;
  }, [leaderboard, myUid]);

  const myGameGuesses = useMemo(() => {
    if (!myUid) return [];
    return gameGuesses.filter((g) => g.uid === myUid);
  }, [gameGuesses, myUid]);

  // 1. Načítání
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
        <span className="text-sm font-medium">Připojuji se k{'\u00A0'}místnosti {roomCode}…</span>
      </div>
    );
  }

  // 2. Místnost neexistuje nebo chyba
  if (roomNotFound || !room) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-amber-400">
            <AlertTriangle className="w-6 h-6" />
            <h1 className="text-lg font-bold text-white">
              {error ? 'Chyba připojení k\u00A0místnosti' : `Místnost ${roomCode} nebyla nalezena`}
            </h1>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            {error ?? 'Zkontroluj 4znakový kód místnosti a\u00A0zkus to znovu.'}
          </p>
          <button
            type="button"
            onClick={onLeaveToHome}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Zpět na hlavní obrazovku
          </button>
        </div>
      </div>
    );
  }

  // 3. Hráč otevřel přímý odkaz `/room/XXXX` (nebo byl odebrán) a zatím není zapsaný v `players`
  //    (podporuje jak připojení v lobby, tak pozdní připojení během rozehrané hry!)
  if (!isModeratorOnly && !myPlayer) {
    return (
      <MultiplayerJoinScreen
        initialCode={room.code}
        lockCode
        isGameAlreadyRunning={room.phase !== 'lobby'}
        takenNicknames={players.map((p) => p.nickname)}
        onBack={onLeaveToHome}
        onJoined={() => {
          // Real-time onSnapshot na `players` okamžitě aktualizuje `myPlayer` a přepne obrazovku
        }}
      />
    );
  }

  // 4. Předsálí (Lobby)
  if (room.phase === 'lobby') {
    return (
      <MultiplayerLobby
        room={room}
        players={players}
        myUid={myUid}
        isHost={isHost}
        onStartGame={hostStartGame}
        onKickPlayer={hostKickPlayer}
        onLeaveRoom={onLeaveToHome}
      />
    );
  }

  // 5. Finální souhrn po posledním kole
  if (room.phase === 'summary') {
    return (
      <MultiplayerSummary
        apiKey={env.mapyApiKey}
        region={region}
        room={room}
        leaderboard={leaderboard}
        myGuesses={myGameGuesses}
        myUid={myUid}
        maxPossibleScore={maxPossibleScore}
        isHost={isHost}
        onStartNewGame={async (startImmediately) => {
          const matchingPool = filterLocations(allLocations, room.settings.filters);
          const poolToUse = matchingPool.length > 0 ? matchingPool : allLocations;
          await hostStartNewGameInRoom(poolToUse, room.settings, startImmediately);
        }}
        onLeaveRoom={onLeaveToHome}
      />
    );
  }

  // 6. Nehrající moderátor během kola
  if (room.phase === 'playing' && isModeratorOnly && currentLocation) {
    return (
      <MultiplayerModeratorView
        room={room}
        location={currentLocation}
        googleMapsApiKey={env.googleMapsApiKey}
        players={players}
        currentRoundGuesses={currentRoundGuesses}
        confirmedCount={confirmedCount}
        timeLeftSeconds={timeLeftSeconds}
        onForceEndRound={hostForceEndRound}
      />
    );
  }

  // 7. Aktivní kolo nebo vyhodnocení kola
  const hasConfirmed = Boolean(myCurrentRoundGuess?.confirmed);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {currentLocation && (
        <StreetViewCanvas location={currentLocation} apiKey={env.googleMapsApiKey} />
      )}

      {/* Neprůhledný HUD vlevo nahoře */}
      <GameHud
        region={region}
        gameMode={room.settings.gameMode}
        currentRound={room.currentRoundIndex + 1}
        totalRounds={totalRounds}
        totalScore={myTotalScore}
        timeLeftSeconds={timeLeftSeconds}
      />

      {/* Stav potvrzených hráčů vpravo nahoře (+ nouzové ukončení kola pro hosta) */}
      {room.phase === 'playing' && (
        <div className="fixed top-3 right-3 z-30 flex items-center gap-2">
          <div className="rounded-xl border border-slate-700/90 bg-slate-950/90 backdrop-blur-md px-3 py-2 text-xs font-semibold text-slate-200 shadow-xl inline-flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-sky-400" />
            <span>
              Potvrdilo{' '}
              <strong className="font-mono text-emerald-400">
                {confirmedCount}/{players.length}
              </strong>
            </span>
            <span className="text-slate-600">•</span>
            <span className="font-mono text-sky-300">{room.code}</span>
          </div>

          {isHost && (
            <button
              type="button"
              onClick={() => void hostForceEndRound()}
              title="Nouzově ukončit kolo hned pro všechny hráče"
              className="rounded-xl border border-amber-500/40 bg-slate-950/90 hover:bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-300 shadow-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              Ukončit kolo
            </button>
          )}
        </div>
      )}

      {/* Velký poloprůhledný odpočet (pouze dokud hráč ještě nepotvrdil tip) */}
      {room.phase === 'playing' && !hasConfirmed && (
        <CountdownOverlay
          timeLeftSeconds={timeLeftSeconds}
          hasGuess={localGuess !== null}
        />
      )}

      {/* Plovoucí 2D mapa (nebo zamčený stav po potvrzení tipu – už nelze změnit!) */}
      {room.phase === 'playing' && currentLocation && (
        <>
          {hasConfirmed ? (
            <aside className="fixed bottom-4 right-4 z-30 w-[min(92vw,340px)] rounded-2xl border border-emerald-500/40 bg-slate-950/95 p-5 shadow-2xl space-y-2.5">
              <div className="flex items-center gap-2.5 text-emerald-400">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-white">Tip potvrzen!</p>
                  <p className="text-xs text-slate-400">
                    Čeká se na ostatní hráče ({confirmedCount}/{players.length})…
                  </p>
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{
                    width: `${players.length > 0 ? Math.round((confirmedCount / players.length) * 100) : 100}%`,
                  }}
                />
              </div>
            </aside>
          ) : (
            <GuessMap
              apiKey={env.mapyApiKey}
              region={region}
              roundKey={`${room.gameNumber}-${room.currentRoundIndex}-${currentLocation.id}`}
              guess={localGuess}
              onPlaceGuess={(coords) => {
                if (!isSubmittingGuess) setLocalGuess(coords);
              }}
              onSubmitGuess={() => {
                if (!isSubmittingGuess) void confirmMyGuess();
              }}
            />
          )}
        </>
      )}

      {/* Výsledková mapa + souhrnná tabulka kola */}
      {room.phase === 'result' && currentLocation && (
        <MultiplayerRoundResult
          apiKey={env.mapyApiKey}
          region={region}
          room={room}
          location={currentLocation}
          leaderboard={leaderboard}
          myUid={myUid}
          isHost={isHost}
          onNextRound={hostNextRound}
        />
      )}
    </main>
  );
}
