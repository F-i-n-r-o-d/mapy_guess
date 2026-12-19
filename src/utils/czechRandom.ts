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

export type CzechRegionName = (typeof CZECH_REGIONS)[number];

/** Kompletní přehled všech 77 okresů ČR rozdělených do krajů (jediný zdroj pravdy). */
export const CZECH_DISTRICTS_BY_REGION: Record<CzechRegionName, readonly string[]> = {
  'Hlavní město Praha': ['Praha'],
  'Středočeský kraj': [
    'Benešov',
    'Beroun',
    'Kladno',
    'Kolín',
    'Kutná Hora',
    'Mělník',
    'Mladá Boleslav',
    'Nymburk',
    'Praha-východ',
    'Praha-západ',
    'Příbram',
    'Rakovník',
  ],
  'Jihočeský kraj': [
    'České Budějovice',
    'Český Krumlov',
    'Jindřichův Hradec',
    'Písek',
    'Prachatice',
    'Strakonice',
    'Tábor',
  ],
  'Plzeňský kraj': [
    'Domažlice',
    'Klatovy',
    'Plzeň-jih',
    'Plzeň-město',
    'Plzeň-sever',
    'Rokycany',
    'Tachov',
  ],
  'Karlovarský kraj': ['Cheb', 'Karlovy Vary', 'Sokolov'],
  'Ústecký kraj': [
    'Děčín',
    'Chomutov',
    'Litoměřice',
    'Louny',
    'Most',
    'Teplice',
    'Ústí nad Labem',
  ],
  'Liberecký kraj': ['Česká Lípa', 'Jablonec nad Nisou', 'Liberec', 'Semily'],
  'Královéhradecký kraj': [
    'Hradec Králové',
    'Jičín',
    'Náchod',
    'Rychnov nad Kněžnou',
    'Trutnov',
  ],
  'Pardubický kraj': ['Chrudim', 'Pardubice', 'Svitavy', 'Ústí nad Orlicí'],
  'Kraj Vysočina': ['Havlíčkův Brod', 'Jihlava', 'Pelhřimov', 'Třebíč', 'Žďár nad Sázavou'],
  'Jihomoravský kraj': [
    'Blansko',
    'Brno-město',
    'Brno-venkov',
    'Břeclav',
    'Hodonín',
    'Vyškov',
    'Znojmo',
  ],
  'Olomoucký kraj': ['Jeseník', 'Olomouc', 'Prostějov', 'Přerov', 'Šumperk'],
  'Zlínský kraj': ['Kroměříž', 'Uherské Hradiště', 'Vsetín', 'Zlín'],
  'Moravskoslezský kraj': [
    'Bruntál',
    'Frýdek-Místek',
    'Karviná',
    'Nový Jičín',
    'Opava',
    'Ostrava-město',
  ],
};

export const ALL_CZECH_DISTRICTS: string[] = Object.values(CZECH_DISTRICTS_BY_REGION)
  .flat()
  .sort((a, b) => a.localeCompare(b, 'cs'));

export function normalizeCzechText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const DISTRICT_TO_REGION_MAP: Record<string, CzechRegionName> = {};
for (const [region, districts] of Object.entries(CZECH_DISTRICTS_BY_REGION)) {
  for (const district of districts) {
    DISTRICT_TO_REGION_MAP[normalizeCzechText(district)] = region as CzechRegionName;
  }
}

export function getRegionForDistrict(districtName: string): CzechRegionName | null {
  return DISTRICT_TO_REGION_MAP[normalizeCzechText(districtName)] ?? null;
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** Zóny českých pohoří pro rychlé cílené generování, když kurátor zvolí prostředí „Hory“. */
export const CZECH_MOUNTAIN_ZONES: GeoBounds[] = [
  // Krkonoše & Jizerské hory
  { minLat: 50.62, maxLat: 50.86, minLng: 15.15, maxLng: 15.88 },
  // Šumava
  { minLat: 48.78, maxLat: 49.24, minLng: 13.15, maxLng: 14.12 },
  // Hrubý Jeseník & Králický Sněžník
  { minLat: 49.94, maxLat: 50.24, minLng: 16.82, maxLng: 17.42 },
  // Moravskoslezské Beskydy & Javorníky
  { minLat: 49.32, maxLat: 49.62, minLng: 18.08, maxLng: 18.68 },
  // Krušné hory
  { minLat: 50.32, maxLat: 50.66, minLng: 12.68, maxLng: 13.78 },
  // Orlické hory
  { minLat: 50.14, maxLat: 50.36, minLng: 16.32, maxLng: 16.65 },
  // Žďárské vrchy (Vysočina)
  { minLat: 49.55, maxLat: 49.74, minLng: 15.86, maxLng: 16.22 },
  // Novohradské hory
  { minLat: 48.62, maxLat: 48.78, minLng: 14.56, maxLng: 14.84 },
];

export interface CzechCitySeed {
  name: string;
  regionName: CzechRegionName;
  districtName: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

/** Výběr větších a okresních měst napříč všemi 14 kraji pro rychlé generování módu „Města“. */
export const CZECH_CITIES_SEED: CzechCitySeed[] = [
  { name: 'Praha', regionName: 'Hlavní město Praha', districtName: 'Praha', lat: 50.0755, lng: 14.4378, radiusKm: 6.5 },
  { name: 'Kladno', regionName: 'Středočeský kraj', districtName: 'Kladno', lat: 50.1473, lng: 14.1029, radiusKm: 2.5 },
  { name: 'Mladá Boleslav', regionName: 'Středočeský kraj', districtName: 'Mladá Boleslav', lat: 50.4113, lng: 14.9032, radiusKm: 2.2 },
  { name: 'Příbram', regionName: 'Středočeský kraj', districtName: 'Příbram', lat: 49.6899, lng: 14.0104, radiusKm: 2.0 },
  { name: 'Kolín', regionName: 'Středočeský kraj', districtName: 'Kolín', lat: 50.0281, lng: 15.2006, radiusKm: 2.0 },
  { name: 'Kutná Hora', regionName: 'Středočeský kraj', districtName: 'Kutná Hora', lat: 49.9484, lng: 15.2682, radiusKm: 1.8 },
  { name: 'Benešov', regionName: 'Středočeský kraj', districtName: 'Benešov', lat: 49.7816, lng: 14.687, radiusKm: 1.6 },
  { name: 'Beroun', regionName: 'Středočeský kraj', districtName: 'Beroun', lat: 49.9638, lng: 14.072, radiusKm: 1.6 },
  { name: 'České Budějovice', regionName: 'Jihočeský kraj', districtName: 'České Budějovice', lat: 48.9745, lng: 14.4743, radiusKm: 3.2 },
  { name: 'Tábor', regionName: 'Jihočeský kraj', districtName: 'Tábor', lat: 49.4144, lng: 14.6578, radiusKm: 2.2 },
  { name: 'Písek', regionName: 'Jihočeský kraj', districtName: 'Písek', lat: 49.3088, lng: 14.1475, radiusKm: 2.0 },
  { name: 'Strakonice', regionName: 'Jihočeský kraj', districtName: 'Strakonice', lat: 49.2614, lng: 13.9024, radiusKm: 1.8 },
  { name: 'Jindřichův Hradec', regionName: 'Jihočeský kraj', districtName: 'Jindřichův Hradec', lat: 49.144, lng: 15.003, radiusKm: 1.8 },
  { name: 'Plzeň', regionName: 'Plzeňský kraj', districtName: 'Plzeň-město', lat: 49.7384, lng: 13.3736, radiusKm: 3.8 },
  { name: 'Klatovy', regionName: 'Plzeňský kraj', districtName: 'Klatovy', lat: 49.3955, lng: 13.2951, radiusKm: 1.8 },
  { name: 'Domažlice', regionName: 'Plzeňský kraj', districtName: 'Domažlice', lat: 49.4406, lng: 12.9298, radiusKm: 1.5 },
  { name: 'Karlovy Vary', regionName: 'Karlovarský kraj', districtName: 'Karlovy Vary', lat: 50.2327, lng: 12.8712, radiusKm: 2.5 },
  { name: 'Cheb', regionName: 'Karlovarský kraj', districtName: 'Cheb', lat: 50.0796, lng: 12.3739, radiusKm: 2.0 },
  { name: 'Sokolov', regionName: 'Karlovarský kraj', districtName: 'Sokolov', lat: 50.1814, lng: 12.6401, radiusKm: 1.8 },
  { name: 'Ústí nad Labem', regionName: 'Ústecký kraj', districtName: 'Ústí nad Labem', lat: 50.6607, lng: 14.0323, radiusKm: 3.0 },
  { name: 'Most', regionName: 'Ústecký kraj', districtName: 'Most', lat: 50.503, lng: 13.6362, radiusKm: 2.5 },
  { name: 'Teplice', regionName: 'Ústecký kraj', districtName: 'Teplice', lat: 50.6404, lng: 13.8245, radiusKm: 2.2 },
  { name: 'Děčín', regionName: 'Ústecký kraj', districtName: 'Děčín', lat: 50.7821, lng: 14.2148, radiusKm: 2.2 },
  { name: 'Chomutov', regionName: 'Ústecký kraj', districtName: 'Chomutov', lat: 50.4605, lng: 13.4178, radiusKm: 2.2 },
  { name: 'Litoměřice', regionName: 'Ústecký kraj', districtName: 'Litoměřice', lat: 50.5335, lng: 14.1318, radiusKm: 1.8 },
  { name: 'Liberec', regionName: 'Liberecký kraj', districtName: 'Liberec', lat: 50.7663, lng: 15.0543, radiusKm: 3.2 },
  { name: 'Jablonec nad Nisou', regionName: 'Liberecký kraj', districtName: 'Jablonec nad Nisou', lat: 50.7243, lng: 15.1711, radiusKm: 2.2 },
  { name: 'Česká Lípa', regionName: 'Liberecký kraj', districtName: 'Česká Lípa', lat: 50.6855, lng: 14.5376, radiusKm: 2.0 },
  { name: 'Hradec Králové', regionName: 'Královéhradecký kraj', districtName: 'Hradec Králové', lat: 50.2104, lng: 15.8252, radiusKm: 3.2 },
  { name: 'Trutnov', regionName: 'Královéhradecký kraj', districtName: 'Trutnov', lat: 50.561, lng: 15.9127, radiusKm: 2.0 },
  { name: 'Náchod', regionName: 'Královéhradecký kraj', districtName: 'Náchod', lat: 50.4167, lng: 16.1629, radiusKm: 1.8 },
  { name: 'Jičín', regionName: 'Královéhradecký kraj', districtName: 'Jičín', lat: 50.4372, lng: 15.3517, radiusKm: 1.6 },
  { name: 'Pardubice', regionName: 'Pardubický kraj', districtName: 'Pardubice', lat: 50.0343, lng: 15.7812, radiusKm: 3.2 },
  { name: 'Chrudim', regionName: 'Pardubický kraj', districtName: 'Chrudim', lat: 49.9511, lng: 15.7956, radiusKm: 1.8 },
  { name: 'Svitavy', regionName: 'Pardubický kraj', districtName: 'Svitavy', lat: 49.7559, lng: 16.4683, radiusKm: 1.6 },
  { name: 'Ústí nad Orlicí', regionName: 'Pardubický kraj', districtName: 'Ústí nad Orlicí', lat: 49.9739, lng: 16.3936, radiusKm: 1.6 },
  { name: 'Jihlava', regionName: 'Kraj Vysočina', districtName: 'Jihlava', lat: 49.3961, lng: 15.5912, radiusKm: 2.5 },
  { name: 'Třebíč', regionName: 'Kraj Vysočina', districtName: 'Třebíč', lat: 49.2149, lng: 15.8817, radiusKm: 2.2 },
  { name: 'Havlíčkův Brod', regionName: 'Kraj Vysočina', districtName: 'Havlíčkův Brod', lat: 49.6079, lng: 15.5807, radiusKm: 1.8 },
  { name: 'Žďár nad Sázavou', regionName: 'Kraj Vysočina', districtName: 'Žďár nad Sázavou', lat: 49.5626, lng: 15.9392, radiusKm: 1.8 },
  { name: 'Brno', regionName: 'Jihomoravský kraj', districtName: 'Brno-město', lat: 49.1951, lng: 16.6068, radiusKm: 4.8 },
  { name: 'Znojmo', regionName: 'Jihomoravský kraj', districtName: 'Znojmo', lat: 48.8555, lng: 16.0488, radiusKm: 2.2 },
  { name: 'Hodonín', regionName: 'Jihomoravský kraj', districtName: 'Hodonín', lat: 48.8489, lng: 17.1324, radiusKm: 2.0 },
  { name: 'Břeclav', regionName: 'Jihomoravský kraj', districtName: 'Břeclav', lat: 48.759, lng: 16.882, radiusKm: 2.0 },
  { name: 'Blansko', regionName: 'Jihomoravský kraj', districtName: 'Blansko', lat: 49.3631, lng: 16.6445, radiusKm: 1.8 },
  { name: 'Vyškov', regionName: 'Jihomoravský kraj', districtName: 'Vyškov', lat: 49.2775, lng: 16.999, radiusKm: 1.8 },
  { name: 'Olomouc', regionName: 'Olomoucký kraj', districtName: 'Olomouc', lat: 49.5938, lng: 17.2509, radiusKm: 3.2 },
  { name: 'Prostějov', regionName: 'Olomoucký kraj', districtName: 'Prostějov', lat: 49.4719, lng: 17.1118, radiusKm: 2.2 },
  { name: 'Přerov', regionName: 'Olomoucký kraj', districtName: 'Přerov', lat: 49.4554, lng: 17.4509, radiusKm: 2.2 },
  { name: 'Šumperk', regionName: 'Olomoucký kraj', districtName: 'Šumperk', lat: 49.9653, lng: 16.9706, radiusKm: 1.8 },
  { name: 'Zlín', regionName: 'Zlínský kraj', districtName: 'Zlín', lat: 49.2265, lng: 17.667, radiusKm: 3.0 },
  { name: 'Kroměříž', regionName: 'Zlínský kraj', districtName: 'Kroměříž', lat: 49.2979, lng: 17.3931, radiusKm: 2.0 },
  { name: 'Uherské Hradiště', regionName: 'Zlínský kraj', districtName: 'Uherské Hradiště', lat: 49.0698, lng: 17.4597, radiusKm: 2.0 },
  { name: 'Vsetín', regionName: 'Zlínský kraj', districtName: 'Vsetín', lat: 49.3387, lng: 17.9962, radiusKm: 2.0 },
  { name: 'Ostrava', regionName: 'Moravskoslezský kraj', districtName: 'Ostrava-město', lat: 49.8209, lng: 18.2625, radiusKm: 4.5 },
  { name: 'Havířov', regionName: 'Moravskoslezský kraj', districtName: 'Karviná', lat: 49.7798, lng: 18.4369, radiusKm: 2.5 },
  { name: 'Opava', regionName: 'Moravskoslezský kraj', districtName: 'Opava', lat: 49.9387, lng: 17.9026, radiusKm: 2.5 },
  { name: 'Frýdek-Místek', regionName: 'Moravskoslezský kraj', districtName: 'Frýdek-Místek', lat: 49.6856, lng: 18.3504, radiusKm: 2.5 },
  { name: 'Nový Jičín', regionName: 'Moravskoslezský kraj', districtName: 'Nový Jičín', lat: 49.5943, lng: 18.0103, radiusKm: 1.8 },
  { name: 'Bruntál', regionName: 'Moravskoslezský kraj', districtName: 'Bruntál', lat: 49.9884, lng: 17.4647, radiusKm: 1.6 },
];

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

const CZECH_BOUNDS: GeoBounds = {
  minLat: 48.6,
  maxLat: 50.96,
  minLng: 12.2,
  maxLng: 18.8,
};

export function isPointInCzechia(lat: number, lng: number): boolean {
  let inside = false;
  for (let i = 0, j = CZECHIA_POLYGON.length - 1; i < CZECHIA_POLYGON.length; j = i, i += 1) {
    const [yi, xi] = CZECHIA_POLYGON[i];
    const [yj, xj] = CZECHIA_POLYGON[j];

    const intersects =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function generateRandomPointInBounds(bounds: GeoBounds, requireInsideCzechia = true): LatLng {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const lat = bounds.minLat + Math.random() * (bounds.maxLat - bounds.minLat);
    const lng = bounds.minLng + Math.random() * (bounds.maxLng - bounds.minLng);
    if (!requireInsideCzechia || isPointInCzechia(lat, lng)) {
      return {
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
      };
    }
  }

  return {
    lat: Number(((bounds.minLat + bounds.maxLat) / 2).toFixed(5)),
    lng: Number(((bounds.minLng + bounds.maxLng) / 2).toFixed(5)),
  };
}

export function generateRandomPointAround(center: LatLng, radiusKm: number): LatLng {
  const angle = Math.random() * Math.PI * 2;
  const distKm = Math.sqrt(Math.random()) * radiusKm;
  const latPerKm = 1 / 111.32;
  const lngPerKm = 1 / (111.32 * Math.cos((center.lat * Math.PI) / 180));

  return {
    lat: Number((center.lat + Math.cos(angle) * distKm * latPerKm).toFixed(5)),
    lng: Number((center.lng + Math.sin(angle) * distKm * lngPerKm).toFixed(5)),
  };
}

/**
 * Vygeneruje náhodný GPS bod uvnitř polygonu České republiky (zaokrouhlený na 5 desetinných míst).
 */
export function generateRandomCzechPoint(): LatLng {
  return generateRandomPointInBounds(CZECH_BOUNDS, true);
}
