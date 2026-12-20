import { useCallback, useEffect, useMemo, useState } from 'react';
import { env, getMissingEnvVars } from './config/env';
import { DEFAULT_REGION_CODE, getRegionConfig } from './config/regions';
import { AdminPage } from './components/admin/AdminPage';
import { CountdownOverlay } from './components/CountdownOverlay';
import { EnvSetupNotice } from './components/EnvSetupNotice';
import { GameHud } from './components/GameHud';
import { GameSummary } from './components/GameSummary';
import { GuessMap } from './components/GuessMap';
import { ModeSelectionScreen } from './components/ModeSelectionScreen';
import { MultiplayerHostSetup } from './components/multiplayer/MultiplayerHostSetup';
import { MultiplayerJoinScreen } from './components/multiplayer/MultiplayerJoinScreen';
import { MultiplayerRoomContainer } from './components/multiplayer/MultiplayerRoomContainer';
import { RoundResultModal } from './components/RoundResultModal';
import { StartScreen } from './components/StartScreen';
import { StreetViewCanvas } from './components/StreetViewCanvas';
import { useGame } from './hooks/useGame';
import { useLocations } from './hooks/useLocations';
import { normalizeRoomCode } from './utils/roomCode';

function SingleplayerScreen({
  onOpenAdmin,
  onBackToMenu,
}: {
  onOpenAdmin: () => void;
  onBackToMenu: () => void;
}) {
  const {
    locations: availableLocations,
    tags: availableTags,
    source: dataSource,
    notice: dataNotice,
    isLoading: isLoadingLocations,
  } = useLocations();

  const {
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
  } = useGame(availableLocations);

  if (phase === 'start') {
    return (
      <StartScreen
        region={region}
        gameMode={gameMode}
        onSelectGameMode={setGameMode}
        maxRoundScore={maxRoundScore}
        roundsCount={roundsCount}
        maxSelectableRounds={maxSelectableRounds}
        onChangeRoundsCount={updateRoundsCount}
        selectedTimeLimit={timeLimitSeconds}
        onSelectTimeLimit={setTimeLimitSeconds}
        filters={filters}
        onChangeFilters={setFilters}
        onResetFilters={resetFilters}
        allLocations={availableLocations}
        availableRegions={availableRegions}
        availableTags={availableTags}
        tagCounts={tagCounts}
        totalLocationsCount={availableLocations.length}
        matchingLocationsCount={filteredLocations.length}
        dataSource={dataSource}
        dataNotice={dataNotice}
        isLoadingLocations={isLoadingLocations}
        onStartGame={() => startGame()}
        onOpenAdmin={onOpenAdmin}
        onBackToMenu={onBackToMenu}
      />
    );
  }

  if (phase === 'summary') {
    return (
      <GameSummary
        apiKey={env.mapyApiKey}
        region={region}
        gameMode={gameMode}
        results={results}
        totalScore={totalScore}
        maxPossibleScore={maxPossibleScore}
        onRestart={restartGame}
        onGoToStart={goToStart}
      />
    );
  }

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* 360° Google Street View přes celou obrazovku */}
      {currentLocation && (
        <StreetViewCanvas location={currentLocation} apiKey={env.googleMapsApiKey} />
      )}

      {/* Neprůhledný HUD v levém horním rohu (překrývá adresu od Googlu) */}
      <GameHud
        region={region}
        gameMode={gameMode}
        currentRound={currentRoundNumber}
        totalRounds={totalRounds}
        totalScore={totalScore}
        timeLeftSeconds={timeLeftSeconds}
      />

      {/* Velký poloprůhledný odpočet uprostřed displeje (10 s bez bodu / 5 s s bodem) */}
      {phase === 'playing' && (
        <CountdownOverlay
          timeLeftSeconds={timeLeftSeconds}
          hasGuess={currentGuess !== null}
        />
      )}

      {/* Plovoucí 2D mapa (Mapy.com) v pravém dolním rohu během hádání */}
      {phase === 'playing' && currentLocation && (
        <GuessMap
          apiKey={env.mapyApiKey}
          region={region}
          roundKey={currentLocation.id}
          guess={currentGuess}
          onPlaceGuess={placeGuess}
          onSubmitGuess={submitGuess}
        />
      )}

      {/* Vyhodnocení kola po kliknutí na Hádat nebo po vypršení času */}
      {phase === 'result' && lastResult && (
        <RoundResultModal
          apiKey={env.mapyApiKey}
          region={region}
          gameMode={gameMode}
          maxRoundScore={maxRoundScore}
          result={lastResult}
          totalRounds={totalRounds}
          onNextRound={nextRound}
        />
      )}
    </main>
  );
}

function MultiplayerHostRoute({
  onBack,
  onRoomCreated,
}: {
  onBack: () => void;
  onRoomCreated: (code: string) => void;
}) {
  const { locations, tags, isLoading } = useLocations();
  return (
    <MultiplayerHostSetup
      allLocations={locations}
      availableTags={tags}
      isLoadingLocations={isLoading}
      onBack={onBack}
      onRoomCreated={onRoomCreated}
    />
  );
}

function MultiplayerRoomRoute({
  code,
  onLeaveToHome,
}: {
  code: string;
  onLeaveToHome: () => void;
}) {
  const { locations } = useLocations();
  return (
    <MultiplayerRoomContainer
      roomCode={code}
      allLocations={locations}
      onLeaveToHome={onLeaveToHome}
    />
  );
}

export function App() {
  const missingVars = getMissingEnvVars();
  const region = useMemo(() => getRegionConfig(DEFAULT_REGION_CODE), []);
  const [locationPath, setLocationPath] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const handlePopState = () =>
      setLocationPath({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextUrl: string) => {
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull === nextUrl) return;
    window.history.pushState({}, '', nextUrl);
    setLocationPath({
      pathname: window.location.pathname,
      search: window.location.search,
    });
  }, []);

  if (missingVars.length > 0) {
    return <EnvSetupNotice missingVars={missingVars} />;
  }

  const { pathname, search } = locationPath;

  if (pathname.startsWith('/admin')) {
    return <AdminPage onBackToGame={() => navigate('/')} />;
  }

  if (pathname.startsWith('/singleplayer')) {
    return (
      <SingleplayerScreen
        onOpenAdmin={() => navigate('/admin')}
        onBackToMenu={() => navigate('/')}
      />
    );
  }

  if (pathname.startsWith('/multiplayer/host')) {
    return (
      <MultiplayerHostRoute
        onBack={() => navigate('/')}
        onRoomCreated={(code) => navigate(`/room/${code}`)}
      />
    );
  }

  if (pathname.startsWith('/multiplayer/join')) {
    const initialCode = new URLSearchParams(search).get('code') ?? '';
    return (
      <MultiplayerJoinScreen
        initialCode={initialCode}
        onBack={() => navigate('/')}
        onJoined={(code) => navigate(`/room/${code}`)}
      />
    );
  }

  const roomMatch = pathname.match(/^\/room\/([A-Za-z0-9]+)/);
  if (roomMatch?.[1]) {
    const normalizedCode = normalizeRoomCode(roomMatch[1]);
    return (
      <MultiplayerRoomRoute
        code={normalizedCode}
        onLeaveToHome={() => navigate('/')}
      />
    );
  }

  return (
    <ModeSelectionScreen
      region={region}
      onSelectSingleplayer={() => navigate('/singleplayer')}
      onSelectHostMultiplayer={() => navigate('/multiplayer/host')}
      onSelectJoinMultiplayer={(prefillCode) =>
        navigate(prefillCode ? `/multiplayer/join?code=${prefillCode}` : '/multiplayer/join')
      }
      onOpenAdmin={() => navigate('/admin')}
    />
  );
}

export default App;
