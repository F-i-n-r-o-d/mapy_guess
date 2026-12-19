import { collection, getDocs, query, where } from 'firebase/firestore';
import rawFallbackLocations from '../data/locations.json';
import { getFirestoreDb } from '../lib/firebase';
import type { GameFilters, GameLocation, LocationTag, RegionCode } from '../types/game';
import { DEFAULT_LOCATION_TAGS, normalizeTagSlug } from '../utils/tags';

export type LocationsDataSource = 'firebase' | 'local-fallback';

export interface LocationsLoadResult {
  locations: GameLocation[];
  source: LocationsDataSource;
  notice?: string;
}

const FALLBACK_LOCATIONS: GameLocation[] = rawFallbackLocations as GameLocation[];

/** Keš v paměti po dobu relace – šetří Firestore čtení při opakovaném hraní a přepínání filtrů. */
const sessionCache = new Map<RegionCode, LocationsLoadResult>();
let tagsSessionCache: LocationTag[] | null = null;

/** Smaže keš v paměti (volá se po úpravě lokací v kurátorském módu). */
export function invalidateLocationsCache(): void {
  sessionCache.clear();
  tagsSessionCache = null;
}

function getLocalFallback(regionCode: RegionCode, notice?: string): LocationsLoadResult {
  const locations = FALLBACK_LOCATIONS.filter(
    (loc) => loc.countryCode === regionCode && loc.status === 'approved',
  );
  return {
    locations,
    source: 'local-fallback',
    notice,
  };
}

function mapFirestoreDoc(id: string, data: Record<string, unknown>): GameLocation | null {
  if (
    typeof data.name !== 'string' ||
    typeof data.countryCode !== 'string' ||
    typeof data.regionName !== 'string' ||
    typeof data.lat !== 'number' ||
    typeof data.lng !== 'number'
  ) {
    return null;
  }

  const rawEnv = data.environment;
  const environment =
    rawEnv === 'city' ||
    rawEnv === 'village' ||
    rawEnv === 'mountains' ||
    rawEnv === 'countryside'
      ? rawEnv
      : 'countryside';

  const rawDifficulty = data.difficulty;
  const difficulty =
    rawDifficulty === 'easy' || rawDifficulty === 'medium' || rawDifficulty === 'hard'
      ? rawDifficulty
      : 'medium';

  const rawStatus = data.status;
  const status =
    rawStatus === 'approved' || rawStatus === 'pending' || rawStatus === 'rejected'
      ? rawStatus
      : 'approved';

  const tags = Array.isArray(data.tags)
    ? data.tags
        .filter((item): item is string => typeof item === 'string')
        .map(normalizeTagSlug)
        .filter(Boolean)
    : [];

  return {
    id,
    countryCode: data.countryCode,
    name: data.name,
    regionName: data.regionName,
    districtName: typeof data.districtName === 'string' ? data.districtName : undefined,
    pano: typeof data.pano === 'string' && data.pano.trim() ? data.pano.trim() : undefined,
    environment,
    difficulty,
    isInhabited: typeof data.isInhabited === 'boolean' ? data.isInhabited : true,
    tags,
    status,
    source: data.source === 'curator' ? 'curator' : 'seed',
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
    lat: data.lat,
    lng: data.lng,
    heading: typeof data.heading === 'number' ? data.heading : undefined,
    pitch: typeof data.pitch === 'number' ? data.pitch : undefined,
    fov: typeof data.fov === 'number' ? data.fov : undefined,
  };
}

/**
 * Načte schválené (`status === 'approved'`) lokace pro zadaný region z Cloud Firestore.
 * Pokud Firebase není nakonfigurován, je prázdný nebo dočasně nedostupný, bezpečně spadne na lokální `locations.json`.
 */
export async function fetchApprovedLocations(
  regionCode: RegionCode,
): Promise<LocationsLoadResult> {
  const cached = sessionCache.get(regionCode);
  if (cached) return cached;

  const db = getFirestoreDb();
  if (!db) {
    const fallback = getLocalFallback(
      regionCode,
      'Firebase zatím není připojen – používají se lokální testovací lokace.',
    );
    sessionCache.set(regionCode, fallback);
    return fallback;
  }

  try {
    const locationsRef = collection(db, 'locations');
    const q = query(
      locationsRef,
      where('countryCode', '==', regionCode),
      where('status', '==', 'approved'),
    );

    const snapshot = await getDocs(q);
    const loaded: GameLocation[] = [];

    snapshot.forEach((docSnap) => {
      const mapped = mapFirestoreDoc(docSnap.id, docSnap.data());
      if (mapped) loaded.push(mapped);
    });

    if (loaded.length === 0) {
      const fallback = getLocalFallback(
        regionCode,
        'Firestore je připojen, ale kolekce `locations` zatím neobsahuje žádné schválené lokace (spusť `pnpm run seed:locations`).',
      );
      sessionCache.set(regionCode, fallback);
      return fallback;
    }

    const result: LocationsLoadResult = {
      locations: loaded,
      source: 'firebase',
    };
    sessionCache.set(regionCode, result);
    return result;
  } catch (error) {
    console.warn('[locationsRepository] Chyba při čtení z Firestore, přepínám na lokální zálohu:', error);
    const fallback = getLocalFallback(
      regionCode,
      'Nepodařilo se načíst lokace z Firestore – hra běží z lokální zálohy.',
    );
    return fallback;
  }
}

/**
 * Načte veřejný číselník tagů z Firestore kolekce `tags` (kešováno v relaci, záloha na DEFAULT_LOCATION_TAGS).
 */
export async function fetchPublicTags(): Promise<LocationTag[]> {
  if (tagsSessionCache) return tagsSessionCache;

  const db = getFirestoreDb();
  if (!db) {
    tagsSessionCache = DEFAULT_LOCATION_TAGS;
    return DEFAULT_LOCATION_TAGS;
  }

  try {
    const snapshot = await getDocs(collection(db, 'tags'));
    if (snapshot.empty) {
      tagsSessionCache = DEFAULT_LOCATION_TAGS;
      return DEFAULT_LOCATION_TAGS;
    }

    const loaded: LocationTag[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const slug = normalizeTagSlug(typeof data.slug === 'string' ? data.slug : docSnap.id);
      const label = typeof data.label === 'string' && data.label.trim() ? data.label.trim() : slug;
      if (slug) {
        loaded.push({ slug, label });
      }
    });

    const sorted = loaded.sort((a, b) => a.label.localeCompare(b.label, 'cs'));
    tagsSessionCache = sorted;
    return sorted;
  } catch {
    return DEFAULT_LOCATION_TAGS;
  }
}

/**
 * Filtruje lokace podle všech kritérií KROMĚ tagů (slouží k výpočtu dostupných počtů u jednotlivých tagů).
 */
export function filterLocationsWithoutTags(
  locations: GameLocation[],
  filters: GameFilters,
): GameLocation[] {
  return locations.filter((loc) => {
    if (filters.environments.length > 0 && !filters.environments.includes(loc.environment)) {
      return false;
    }
    if (filters.regionName && loc.regionName !== filters.regionName) {
      return false;
    }
    if (filters.difficulty && loc.difficulty !== filters.difficulty) {
      return false;
    }
    if (filters.onlyInhabited && !loc.isInhabited) {
      return false;
    }
    return true;
  });
}

/**
 * Čistá funkce pro filtrování lokací podle nastavení zvoleného hráčem před startem hry.
 * - Prázdné pole tagů znamená „povolit vše“.
 * - `tagMode === 'or'`: sjednocení (lokace má alespoň jeden z vybraných tagů).
 * - `tagMode === 'and'`: průnik (lokace má všechny vybrané tagy zároveň).
 */
export function filterLocations(
  locations: GameLocation[],
  filters: GameFilters,
): GameLocation[] {
  const baseMatches = filterLocationsWithoutTags(locations, filters);
  if (filters.tags.length === 0) {
    return baseMatches;
  }

  if (filters.tagMode === 'and') {
    return baseMatches.filter((loc) => filters.tags.every((tag) => loc.tags.includes(tag)));
  }

  return baseMatches.filter((loc) => loc.tags.some((tag) => filters.tags.includes(tag)));
}
