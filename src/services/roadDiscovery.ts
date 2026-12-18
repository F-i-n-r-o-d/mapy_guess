import type { LatLng } from '../types/game';
import { generateRandomCzechPoint } from '../utils/czechRandom';

export interface DiscoveredRoadPoint {
  coords: LatLng;
  heading: number;
  roadRef?: string;
  roadName?: string;
  highwayType?: string;
  isBridge: boolean;
  snappedToRoad: boolean;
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
 * Požaduje `number=6` kandidátů a přednostně vybere pojmenovanou/očíslovanou silnici (mimo lesní cesty).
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

    // Preferuj silnici s názvem nebo číslem (bezejmenné úseky bývají polní/lesní cesty)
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

/**
 * Vygeneruje náhodný bod v ČR a přichytí ho na nejbližší sjízdnou českou silnici přes OSRM.
 */
export async function discoverRandomCzechRoadPoint(): Promise<DiscoveredRoadPoint> {
  let bestFallback: { coords: LatLng; roadName?: string } | null = null;

  // Až 4 rychlé pokusy, abychom přednostně trefili pojmenovanou/hlavní silnici do 4 km od vygenerovaného bodu
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const seedPoint = generateRandomCzechPoint();
    const snapped = await snapToNearestDrivableRoad(seedPoint);
    if (!snapped) continue;

    if (!bestFallback) {
      bestFallback = snapped;
    }

    if (snapped.roadName && snapped.distanceM <= 4500) {
      const roadRefMatch = snapped.roadName.match(/\b(D\d+|I\/\d+|II\/\d+|III\/\d+)\b/i);
      return {
        coords: snapped.coords,
        heading: Math.floor(Math.random() * 360),
        roadRef: roadRefMatch?.[1]?.toUpperCase(),
        roadName: snapped.roadName,
        isBridge: false,
        snappedToRoad: true,
      };
    }
  }

  if (bestFallback) {
    return {
      coords: bestFallback.coords,
      heading: Math.floor(Math.random() * 360),
      roadName: bestFallback.roadName,
      isBridge: false,
      snappedToRoad: true,
    };
  }

  return {
    coords: generateRandomCzechPoint(),
    heading: Math.floor(Math.random() * 360),
    isBridge: false,
    snappedToRoad: false,
  };
}
