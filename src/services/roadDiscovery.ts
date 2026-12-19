import type { LatLng, LocationEnvironment } from '../types/game';
import {
  CZECH_CITIES_SEED,
  CZECH_MOUNTAIN_ZONES,
  generateRandomCzechPoint,
  generateRandomPointAround,
  generateRandomPointInBounds,
  normalizeCzechText,
  type GeoBounds,
} from '../utils/czechRandom';
import {
  fetchAreaBoundingBox,
  reverseGeocodeCzech,
  type AutoFillSettings,
  type ReverseGeocodeSuggestion,
} from './geocoding';

export type InhabitedGeneratorMode = 'any' | 'inhabited' | 'remote';

export interface RoadGeneratorCriteria {
  regionName: string | null;
  districtName: string | null;
  environment: LocationEnvironment | null;
  inhabitedMode: InhabitedGeneratorMode;
  settings: AutoFillSettings;
}

export interface DiscoveredRoadPoint {
  coords: LatLng;
  heading: number;
  roadRef?: string;
  roadName?: string;
  highwayType?: string;
  isBridge: boolean;
  snappedToRoad: boolean;
}

export interface TargetedDiscoveryResult {
  point: DiscoveredRoadPoint;
  suggestion: ReverseGeocodeSuggestion | null;
  matchedAllCriteria: boolean;
  unmatchedReasons: string[];
  attemptsUsed: number;
}

interface OsrmWaypoint {
  name?: string;
  distance?: number;
  location?: [number, number]; // [lng, lat]
}

interface OsrmNearestResponse {
  code?: string;
  waypoints?: OsrmWaypoint[];
}

/**
 * Přichytí libovolný bod na nejbližší sjízdnou silnici přes bezplatné OSRM Nearest API (~60 ms).
 */
async function snapToNearestDrivableRoad(
  point: LatLng,
): Promise<{ coords: LatLng; roadName?: string; distanceM: number } | null> {
  const url = `https://router.project-osrm.org/nearest/v1/driving/${point.lng},${point.lat}?number=6`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as OsrmNearestResponse;
    if (data.code !== 'Ok' || !Array.isArray(data.waypoints) || data.waypoints.length === 0) {
      return null;
    }

    const valid = data.waypoints.filter(
      (wp): wp is Required<Pick<OsrmWaypoint, 'location'>> & OsrmWaypoint =>
        Array.isArray(wp.location) && wp.location.length === 2,
    );
    if (valid.length === 0) return null;

    const named = valid.find((wp) => typeof wp.name === 'string' && wp.name.trim().length > 0);
    const chosen = named ?? valid[0];

    return {
      coords: {
        lat: Number(chosen.location[1].toFixed(6)),
        lng: Number(chosen.location[0].toFixed(6)),
      },
      roadName: chosen.name?.trim() || undefined,
      distanceM: typeof chosen.distance === 'number' ? chosen.distance : 0,
    };
  } catch {
    return null;
  }
}

function pickCandidateSeedPoint(
  criteria: RoadGeneratorCriteria,
  areaBounds: GeoBounds | null,
): LatLng {
  // 1. Pokud chceme konkrétně „Města“, vyber odpovídající město v kraji/okresu (nebo z celé ČR)
  if (criteria.environment === 'city') {
    const matchingCities = CZECH_CITIES_SEED.filter((city) => {
      if (
        criteria.districtName &&
        normalizeCzechText(city.districtName) !== normalizeCzechText(criteria.districtName)
      ) {
        return false;
      }
      if (
        criteria.regionName &&
        normalizeCzechText(city.regionName) !== normalizeCzechText(criteria.regionName)
      ) {
        return false;
      }
      return true;
    });

    if (matchingCities.length > 0) {
      const city = matchingCities[Math.floor(Math.random() * matchingCities.length)];
      return generateRandomPointAround({ lat: city.lat, lng: city.lng }, city.radiusKm);
    }
  }

  // 2. Pokud je omezen konkrétní okres nebo kraj, losujeme přímo uvnitř jeho bounding boxu
  if (areaBounds) {
    return generateRandomPointInBounds(areaBounds, true);
  }

  // 3. Pokud chceme „Hory“ (bez omezení na nížinný okres), losujeme v českých pohořích
  if (criteria.environment === 'mountains') {
    const zone = CZECH_MOUNTAIN_ZONES[Math.floor(Math.random() * CZECH_MOUNTAIN_ZONES.length)];
    return generateRandomPointInBounds(zone, true);
  }

  // 4. Výchozí: náhodný bod uvnitř hranic ČR
  return generateRandomCzechPoint();
}

function evaluateCriteria(
  suggestion: ReverseGeocodeSuggestion,
  criteria: RoadGeneratorCriteria,
): { score: number; unmatched: string[] } {
  let score = 0;
  const unmatched: string[] = [];

  if (criteria.districtName) {
    if (normalizeCzechText(suggestion.districtName) === normalizeCzechText(criteria.districtName)) {
      score += 4;
    } else {
      unmatched.push(`okres ${criteria.districtName}`);
    }
  }

  if (criteria.regionName) {
    if (normalizeCzechText(suggestion.regionName) === normalizeCzechText(criteria.regionName)) {
      score += 3;
    } else {
      unmatched.push(criteria.regionName);
    }
  }

  if (criteria.environment) {
    if (suggestion.environment === criteria.environment) {
      score += 3;
    } else {
      const envLabels: Record<LocationEnvironment, string> = {
        city: 'Město',
        village: 'Vesnice',
        mountains: 'Hory',
        countryside: 'Venkov',
      };
      unmatched.push(`prostředí ${envLabels[criteria.environment]}`);
    }
  }

  if (criteria.inhabitedMode === 'inhabited') {
    if (suggestion.isInhabited) {
      score += 2;
    } else {
      unmatched.push(`do ${criteria.settings.maxSettlementDistanceKm} km od obce`);
    }
  } else if (criteria.inhabitedMode === 'remote') {
    if (!suggestion.isInhabited) {
      score += 2;
    } else {
      unmatched.push('odlehlé místo');
    }
  }

  return { score, unmatched };
}

/**
 * Cílený generátor české silnice:
 * Vygeneruje bod podle zvolených kritérií (kraj, okres, prostředí, vzdálenost k obci),
 * přichytí ho na sjízdnou silnici přes OSRM a rovnou vrátí předvyplněná metadata.
 */
export async function discoverTargetedCzechRoadPoint(
  criteria: RoadGeneratorCriteria,
  onProgress?: (label: string) => void,
): Promise<TargetedDiscoveryResult> {
  const hasStrictCriteria = Boolean(
    criteria.regionName ||
      criteria.districtName ||
      criteria.environment ||
      criteria.inhabitedMode !== 'any',
  );

  // 1. Pokud je vybraný okres nebo kraj, dotáhneme (a zakešujeme) jeho bounding box
  let areaBounds: GeoBounds | null = null;
  if (criteria.districtName) {
    onProgress?.(`Zaměřuji okres ${criteria.districtName}…`);
    areaBounds = await fetchAreaBoundingBox(`okres ${criteria.districtName}`);
  } else if (criteria.regionName) {
    onProgress?.(`Zaměřuji ${criteria.regionName}…`);
    areaBounds = await fetchAreaBoundingBox(criteria.regionName);
  }

  const maxAttempts = hasStrictCriteria ? 7 : 3;
  let best: {
    point: DiscoveredRoadPoint;
    suggestion: ReverseGeocodeSuggestion | null;
    score: number;
    unmatched: string[];
  } | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const areaLabel = criteria.districtName
      ? `okres ${criteria.districtName}`
      : criteria.regionName || 'ČR';
    onProgress?.(`Hledám silnici (${areaLabel}, pokus ${attempt}/${maxAttempts})…`);

    const seed = pickCandidateSeedPoint(criteria, areaBounds);
    const snapped = await snapToNearestDrivableRoad(seed);

    const coords = snapped?.coords ?? seed;
    const roadRefMatch = snapped?.roadName?.match(/\b(D\d+|I\/\d+|II\/\d+|III\/\d+)\b/i);
    const point: DiscoveredRoadPoint = {
      coords,
      heading: Math.floor(Math.random() * 360),
      roadRef: roadRefMatch?.[1]?.toUpperCase(),
      roadName: snapped?.roadName,
      isBridge: false,
      snappedToRoad: Boolean(snapped),
    };

    try {
      const suggestion = await reverseGeocodeCzech(coords, criteria.settings, point);
      const { score, unmatched } = evaluateCriteria(suggestion, criteria);

      if (unmatched.length === 0) {
        return {
          point,
          suggestion,
          matchedAllCriteria: true,
          unmatchedReasons: [],
          attemptsUsed: attempt,
        };
      }

      if (!best || score > best.score) {
        best = { point, suggestion, score, unmatched };
      }
    } catch {
      if (!best) {
        best = {
          point,
          suggestion: null,
          score: -1,
          unmatched: ['nepodařilo se ověřit metadata'],
        };
      }
    }
  }

  if (best) {
    return {
      point: best.point,
      suggestion: best.suggestion,
      matchedAllCriteria: best.unmatched.length === 0,
      unmatchedReasons: best.unmatched,
      attemptsUsed: maxAttempts,
    };
  }

  return {
    point: {
      coords: generateRandomCzechPoint(),
      heading: Math.floor(Math.random() * 360),
      isBridge: false,
      snappedToRoad: false,
    },
    suggestion: null,
    matchedAllCriteria: false,
    unmatchedReasons: ['OSRM / Nominatim dočasně neodpovídá'],
    attemptsUsed: maxAttempts,
  };
}
