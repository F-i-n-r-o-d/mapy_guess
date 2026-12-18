import type { LatLng, RegionConfig } from '../types/game';

const EARTH_RADIUS_KM = 6371.0088;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Výpočet vzdušné vzdálenosti mezi dvěma GPS body v kilometrech
 * pomocí Haversineova vzorce.
 */
export function calculateDistanceKm(pointA: LatLng, pointB: LatLng): number {
  const dLat = toRadians(pointB.lat - pointA.lat);
  const dLng = toRadians(pointB.lng - pointA.lng);

  const lat1 = toRadians(pointA.lat);
  const lat2 = toRadians(pointB.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const a = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_KM * c;
}

/**
 * Výpočet skóre 0 až maxScore (5 000 bodů) pomocí exponenciální křivky
 * parametrizované koeficientem vybraného regionu.
 */
export function calculateScore(distanceKm: number, region: RegionConfig): number {
  if (distanceKm <= region.perfectRadiusKm) {
    return region.maxScore;
  }

  const rawScore = region.maxScore * Math.exp(-distanceKm / region.scoreDecayKm);
  return Math.max(0, Math.min(region.maxScore, Math.round(rawScore)));
}

/**
 * Lidsky čitelné formátování vzdálenosti v češtině.
 */
export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    const meters = Math.round(distanceKm * 1000);
    return `${meters.toLocaleString('cs-CZ')} m`;
  }

  const fractionDigits = distanceKm < 10 ? 2 : 1;
  return `${distanceKm.toLocaleString('cs-CZ', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })} km`;
}

export function formatScore(score: number): string {
  return score.toLocaleString('cs-CZ');
}
