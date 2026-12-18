import type { RegionCode, RegionConfig, TimeLimitSeconds } from '../types/game';

export const DEFAULT_REGION_CODE: RegionCode = 'CZ';

/** Počet kol v jedné hře (v MVP vybíráme 5 náhodných lokací z připravené sady). */
export const ROUNDS_PER_GAME = 5;

/** Výchozí časový limit na jedno kolo (v sekundách). */
export const DEFAULT_TIME_LIMIT_SECONDS: TimeLimitSeconds = 30;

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
