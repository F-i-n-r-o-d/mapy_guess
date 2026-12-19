import { useCallback, useEffect, useState } from 'react';
import { env, getMissingEnvVars } from './config/env';
import { AdminPage } from './components/admin/AdminPage';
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
        selectedTimeLimit={timeLimitSeconds}
        onSelectTimeLimit={setTimeLimitSeconds}
        filters={filters}
        onChangeFilters={setFilters}
        onResetFilters={resetFilters}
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
        currentRound={currentRoundNumber}
        totalRounds={totalRounds}
        totalScore={totalScore}
        timeLeftSeconds={timeLeftSeconds}
      />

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
