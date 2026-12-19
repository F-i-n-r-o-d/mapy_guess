import { useCallback, useEffect, useState } from 'react';
import { env, getMissingEnvVars } from './config/env';
import { AdminPage } from './components/admin/AdminPage';
import { CountdownOverlay } from './components/CountdownOverlay';
import { EnvSetupNotice } from './components/EnvSetupNotice';
import { GameHud } from './components/GameHud';
import { GameSummary } from './components/GameSummary';
import { GuessMap } from './components/GuessMap';
import { RoundResultModal } from './components/RoundResultModal';
import { StartScreen } from './components/StartScreen';
import { StreetViewCanvas } from './components/StreetViewCanvas';
import { useGame } from './hooks/useGame';
import { useLocations } from './hooks/useLocations';

function GameScreen({ onOpenAdmin }: { onOpenAdmin: () => void }) {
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

export function App() {
  const missingVars = getMissingEnvVars();
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname === nextPath) return;
    window.history.pushState({}, '', nextPath);
    setPathname(nextPath);
  }, []);

  if (missingVars.length > 0) {
    return <EnvSetupNotice missingVars={missingVars} />;
  }

  if (pathname.startsWith('/admin')) {
    return <AdminPage onBackToGame={() => navigate('/')} />;
  }

  return <GameScreen onOpenAdmin={() => navigate('/admin')} />;
}

export default App;
