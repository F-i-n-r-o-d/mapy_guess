import { collection, getDocs, query, where } from 'firebase/firestore';
import rawFallbackLocations from '../data/locations.json';
import { getFirestoreDb } from '../lib/firebase';
import type { GameFilters, GameLocation, RegionCode } from '../types/game';
import { normalizeTagSlug } from '../utils/tags';

export type LocationsDataSource = 'firebase' | 'local-fallback';

export interface LocationsLoadResult {
  locations: GameLocation[];
  source: LocationsDataSource;
  notice?: string;
}

const FALLBACK_LOCATIONS: GameLocation[] = rawFallbackLocations as GameLocation[];

/** Keš v paměti po dobu relace – šetří Firestore čtení při opakovaném hraní a přepínání filtrů. */
const sessionCache = new Map<RegionCode, LocationsLoadResult>();

/** Smaže keš v paměti (volá se po úpravě lokací v kurátorském módu). */
export function invalidateLocationsCache(): void {
  sessionCache.clear();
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
 * Čistá funkce pro filtrování lokací podle nastavení zvoleného hráčem před startem hry.
 */
export function filterLocations(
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
