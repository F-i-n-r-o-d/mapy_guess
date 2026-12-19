interface CountdownOverlayProps {
  timeLeftSeconds: number | null;
  hasGuess: boolean;
}

/**
 * Nenásilné, plně průklikové upozornění na docházející čas uprostřed displeje:
 * - Bez vybraného bodu na mapě se spouští 10 s před koncem.
 * - S vybraným bodem na mapě až 5 s před koncem.
 * Číslo na začátku sekundy blikne a pak zprůhlední jako vodoznak, aby nekazilo čtení cedulí.
 */
export function CountdownOverlay({ timeLeftSeconds, hasGuess }: CountdownOverlayProps) {
  if (timeLeftSeconds === null || timeLeftSeconds <= 0) return null;

  const threshold = hasGuess ? 5 : 10;
  if (timeLeftSeconds > threshold) return null;

  const isCritical = timeLeftSeconds <= 5;

  return (
    <div
      aria-live="polite"
      className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col items-center justify-center overflow-hidden"
    >
      {/* Jemná pulzující viněta po okraji displeje */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          isCritical
            ? 'shadow-[inset_0_0_90px_rgba(244,63,94,0.28)]'
            : 'shadow-[inset_0_0_70px_rgba(245,158,11,0.18)]'
        }`}
      />

      {/* Velké poloprůhledné číslo uprostřed */}
      <div
        key={timeLeftSeconds}
        className="animate-countdown-tick flex flex-col items-center gap-2"
      >
        <span
          className={`font-mono font-black tabular-nums leading-none text-[112px] sm:text-[156px] drop-shadow-[0_6px_28px_rgba(2,6,23,0.65)] ${
            isCritical ? 'text-rose-500' : 'text-amber-400'
          }`}
        >
          {timeLeftSeconds}
        </span>
      </div>

      {/* Decentní připomínka pouze pokud hráč ještě neumístil špendlík */}
      {!hasGuess && (
        <span
          className={`mt-2 rounded-full px-3.5 py-1 text-xs font-semibold tracking-wide backdrop-blur-sm border ${
            isCritical
              ? 'bg-rose-950/65 border-rose-500/40 text-rose-200'
              : 'bg-slate-950/55 border-amber-500/35 text-amber-200'
          }`}
        >
          Vyber místo na mapě!
        </span>
      )}
    </div>
  );
}
