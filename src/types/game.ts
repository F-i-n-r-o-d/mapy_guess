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

/** Herní mód počítání skóre: 'classic' (jen vzdálenost) vs. 'speed' (Rychlík = vzdálenost + bonus za čas). */
export type GameMode = 'classic' | 'speed';

/** Typ prostředí lokace pro přednastavení hry. */
export type LocationEnvironment = 'city' | 'village' | 'mountains' | 'countryside';

/**
 * Obtížnost lokace. Prozatím ji nastavuje kurátor/seed,
 * do budoucna ji půjde dynamicky přepočítávat podle úspěšnosti hráčů.
 */
export type LocationDifficulty = 'easy' | 'medium' | 'hard';

/** Schvalovací stav lokace pro kurátorský workflow. */
export type LocationStatus = 'approved' | 'pending' | 'rejected';

/** Položka číselníku tagů ve Firestore (kolekce `tags`), ID dokumentu = normalizovaný `slug`. */
export interface LocationTag {
  slug: string;
  label: string;
}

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
  /** Kraj pro kontext ve výsledku kola a filtrování. */
  regionName: string;
  /** Okres pro detailnější filtrování v dalších fázích. */
  districtName?: string;
  /**
   * Volitelné přesné ID Google Street View panoramatu.
   * Pokud je vyplněno, Embed API otevře přesně toto panorama a `lat,lng` slouží jako záloha.
   */
  pano?: string;
  /** Typ prostředí (město / vesnice / hory / venkov). */
  environment: LocationEnvironment;
  /** Počáteční odhad obtížnosti (do budoucna lze automatizovat dle statistik hráčů). */
  difficulty: LocationDifficulty;
  /** `true` = v obci nebo v těsné blízkosti obce (~do 1 km); `false` = odlehlý úsek / příroda. */
  isInhabited: boolean;
  /** Normalizované slugy doplňkových tagů (např. 'hlavni-tah', 'most'). */
  tags: string[];
  /** Stav schválení – běžná hra načítá pouze `'approved'`. */
  status: LocationStatus;
  /** Původ záznamu (`seed` vs. `curator`). */
  source?: 'seed' | 'curator';
  createdAt?: string;
  /** Výchozí směr pohledu kamery ve stupních (0–360). */
  heading?: number;
  /** Vertikální náklon kamery (-90 až 90). */
  pitch?: number;
  /** Zorné pole kamery (10–100). */
  fov?: number;
}

/** Režim kombinace vybraných tagů: 'or' = sjednocení (alespoň jeden), 'and' = průnik (všechny zároveň). */
export type TagFilterMode = 'or' | 'and';

export interface GameFilters {
  /** Prázdné pole = povolena všechna prostředí. */
  environments: LocationEnvironment[];
  /** `null` = všechny kraje. */
  regionName: string | null;
  /** `null` = všechny obtížnosti. */
  difficulty: LocationDifficulty | null;
  /** `true` = vynechat odlehlá neobydlená místa (`isInhabited === true`). */
  onlyInhabited: boolean;
  /** Prázdné pole = povoleny všechny tagy. */
  tags: string[];
  /** Logická operace mezi více vybranými tagy (výchozí 'or'). */
  tagMode: TagFilterMode;
}

export const DEFAULT_GAME_FILTERS: GameFilters = {
  environments: [],
  regionName: null,
  difficulty: null,
  onlyInhabited: false,
  tags: [],
  tagMode: 'or',
};

export interface RoundResult {
  roundNumber: number;
  location: GameLocation;
  /** `null`, pokud hráči vypršel čas před umístěním špendlíku. */
  guess: LatLng | null;
  /** `null`, pokud nebyl umístěn žádný tip. */
  distanceKm: number | null;
  /** Body získané za vzdálenost (0–5 000). */
  distanceScore: number;
  /** Bonusové body za rychlost v módu Rychlík (0–5 000; v Klasiku nebo při vypršení času vždy 0). */
  timeBonus: number;
  /** Celkové body za kolo (`distanceScore + timeBonus`). */
  score: number;
  /** Doba strávená v kole v sekundách (zaokrouhleno na desetiny). */
  elapsedSeconds: number;
  /** `true`, pokud kolo ukončil časový limit. */
  timedOut: boolean;
}

export type GamePhase = 'start' | 'playing' | 'result' | 'summary';
