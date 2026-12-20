import type { GameMode, RegionCode, RegionConfig, TimeLimitSeconds } from '../types/game';

export const DEFAULT_REGION_CODE: RegionCode = 'CZ';

/** Nastavitelná délka hry v počtu kol. */
export const MIN_ROUNDS_PER_GAME = 1;
export const MAX_ROUNDS_PER_GAME = 20;
export const DEFAULT_ROUNDS_PER_GAME = 5;

/** Výchozí časový limit na jedno kolo (v sekundách). */
export const DEFAULT_TIME_LIMIT_SECONDS: TimeLimitSeconds = 30;

/** Výchozí herní mód. */
export const DEFAULT_GAME_MODE: GameMode = 'classic';

/** Maximální bonus za rychlost v módu Rychlík (za jedno kolo). */
export const SPEED_BONUS_MAX_SCORE = 5000;

/** Referenční doba v sekundách pro mód Rychlík při hře bez časového limitu (od 2 min = 0 b.). */
export const UNLIMITED_SPEED_REFERENCE_SECONDS = 120;

export interface TimeLimitOption {
  value: TimeLimitSeconds;
  label: string;
  hint: string;
}

export const TIME_LIMIT_OPTIONS: TimeLimitOption[] = [
  { value: 30, label: '30 s', hint: 'Rychlá klasika' },
  { value: 60, label: '60 s', hint: 'Střední tempo' },
  { value: 120, label: '2 min', hint: 'Pohodové hledání' },
  { value: null, label: 'Bez limitu', hint: 'Trénink' },
];

export interface GameModeOption {
  value: GameMode;
  label: string;
  shortHint: string;
  tooltip: string;
}

export const GAME_MODE_OPTIONS: GameModeOption[] = [
  {
    value: 'classic',
    label: 'Klasik',
    shortHint: 'Max 5 000 b. / kolo',
    tooltip:
      'Klasické bodování pouze podle vzdušné vzdálenosti od cíle (0 až 5\u00A0000 bodů za kolo). Čas slouží jen jako limit kola.',
  },
  {
    value: 'speed',
    label: 'Rychlík',
    shortHint: 'Max 10 000 b. / kolo',
    tooltip:
      'Až 5\u00A0000\u00A0b. za vzdálenost + až 5\u00A0000\u00A0b. bonus za rychlé ruční potvrzení tipu (tlačítkem Hádat nebo Mezerníkem). Po potvrzení už tip nezměníš. Pokud čas vyprší bez potvrzení, dostaneš za rychlost 0\u00A0b. U\u00A0hry bez limitu klesá bonus na 0\u00A0b. po 2\u00A0minutách.',
  },
];

export function getMaxRoundScore(region: RegionConfig, mode: GameMode): number {
  return mode === 'speed' ? region.maxScore + SPEED_BONUS_MAX_SCORE : region.maxScore;
}

/**
 * Modulární konfigurace regionů.
 * Pro přidání nového státu v dalších fázích stačí doplnit záznam sem
 * a přidat lokace s odpovídajícím `countryCode` do datové vrstvy.
 */
export const REGIONS: Record<string, RegionConfig> = {
  CZ: {
    code: 'CZ',
    name: 'Česká republika',
    shortName: 'ČR',
    center: { lat: 49.8175, lng: 15.473 },
    defaultZoom: 7,
    minZoom: 5,
    maxZoom: 18,
    scoreDecayKm: 65,
    perfectRadiusKm: 0.05,
    maxScore: 5000,
  },
};

export function getRegionConfig(code: RegionCode): RegionConfig {
  return REGIONS[code] ?? REGIONS[DEFAULT_REGION_CODE];
}
