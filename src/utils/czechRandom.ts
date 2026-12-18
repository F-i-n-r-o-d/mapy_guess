import type { LatLng } from '../types/game';

/** Oficiální seznam 14 krajů České republiky pro konzistentní filtrování v databázi. */
export const CZECH_REGIONS = [
  'Hlavní město Praha',
  'Středočeský kraj',
  'Jihočeský kraj',
  'Plzeňský kraj',
  'Karlovarský kraj',
  'Ústecký kraj',
  'Liberecký kraj',
  'Královéhradecký kraj',
  'Pardubický kraj',
  'Kraj Vysočina',
  'Jihomoravský kraj',
  'Olomoucký kraj',
  'Zlínský kraj',
  'Moravskoslezský kraj',
] as const;

/**
 * Zjednodušený polygon hranic České republiky ([lat, lng]),
 * lehce stažený dovnitř hranic, aby generované body spolehlivě padaly do ČR.
 */
const CZECHIA_POLYGON: [number, number][] = [
  [50.25, 12.22],
  [50.42, 12.88],
  [50.68, 13.55],
  [50.85, 14.28],
  [50.94, 14.55],
  [50.85, 15.12],
  [50.74, 15.72],
  [50.56, 16.25],
  [50.25, 16.62],
  [50.28, 17.32],
  [50.16, 17.78],
  [49.94, 18.28],
  [49.75, 18.68],
  [49.55, 18.78],
  [49.32, 18.35],
  [49.02, 17.98],
  [48.85, 17.52],
  [48.68, 16.95],
  [48.78, 16.45],
  [48.84, 15.85],
  [48.95, 15.15],
  [48.62, 14.32],
  [48.78, 13.85],
  [49.12, 13.25],
  [49.45, 12.78],
  [49.78, 12.55],
  [50.05, 12.35],
];

const BOUNDS = {
  minLat: 48.6,
  maxLat: 50.96,
  minLng: 12.2,
  maxLng: 18.8,
};

function isPointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];

    const intersects =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Vygeneruje náhodný GPS bod uvnitř polygonu České republiky (zaokrouhlený na 5 desetinných míst).
 */
export function generateRandomCzechPoint(): LatLng {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const lat = BOUNDS.minLat + Math.random() * (BOUNDS.maxLat - BOUNDS.minLat);
    const lng = BOUNDS.minLng + Math.random() * (BOUNDS.maxLng - BOUNDS.minLng);

    if (isPointInPolygon(lat, lng, CZECHIA_POLYGON)) {
      return {
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
      };
    }
  }

  // Bezpečná záloha (střed ČR)
  return { lat: 49.8175, lng: 15.473 };
}
