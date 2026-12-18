export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * ISO kód regionu/státu. V MVP používáme 'CZ',
 * typ ale umožňuje snadno přidat další státy či nadregiony (např. 'SK', 'EU').
 */
export type RegionCode = 'CZ' | (string & {});

/** Nastavitelný časový limit na jedno kolo v sekundách (`null` = bez limitu). */
export type TimeLimitSeconds = 30 | 60 | 120 | null;

export interface RegionConfig {
  code: RegionCode;
  name: string;
  shortName: string;
  center: LatLng;
  defaultZoom: number;
  minZoom: number;
  maxZoom: number;
  /**
   * Koeficient exponenciálního poklesu skóre v km.
   * Čím větší stát/region, tím vyšší hodnota, aby zůstalo bodování vyvážené.
   */
  scoreDecayKm: number;
  /** Vzdálenost v km, do které hráč získá plný počet bodů. */
  perfectRadiusKm: number;
  maxScore: number;
}

export interface GameLocation extends LatLng {
  id: string;
  countryCode: RegionCode;
  /** Název lokace zobrazený hráči až po vyhodnocení kola. */
  name: string;
  /** Kraj nebo oblast pro kontext ve výsledku kola a budoucí filtrování. */
  regionName: string;
  /**
   * Volitelné přesné ID Google Street View panoramatu.
   * Pokud je vyplněno, Embed API otevře přesně toto panorama a `lat,lng` slouží jako záloha.
   */
  pano?: string;
  /** Volitelné štítky pro budoucí přednastavení hry (např. 'silnice', 'hory', 'most', 'venkov'). */
  tags?: string[];
  /** Výchozí směr pohledu kamery ve stupních (0–360). */
  heading?: number;
  /** Vertikální náklon kamery (-90 až 90). */
  pitch?: number;
  /** Zorné pole kamery (10–100). */
  fov?: number;
}

export interface RoundResult {
  roundNumber: number;
  location: GameLocation;
  /** `null`, pokud hráči vypršel čas před umístěním špendlíku. */
  guess: LatLng | null;
  /** `null`, pokud nebyl umístěn žádný tip. */
  distanceKm: number | null;
  score: number;
  /** `true`, pokud kolo ukončil časový limit. */
  timedOut: boolean;
}

export type GamePhase = 'start' | 'playing' | 'result' | 'summary';
