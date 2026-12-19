import type { LatLng, LocationEnvironment } from '../types/game';
import {
  CZECH_REGIONS,
  getRegionForDistrict,
  normalizeCzechText,
  type GeoBounds,
} from '../utils/czechRandom';
import { calculateDistanceKm } from '../utils/geo';

export interface AutoFillSettings {
  /** Poloměr v km kolem bodu, ve kterém hledáme vrcholy/vyvýšeniny (výchozí 5 km). */
  mountainRadiusKm: number;
  /** Minimální nadmořská výška v metrech, nad kterou se oblast označí jako Hory (výchozí 750 m). */
  mountainMinElevationMeters: number;
  /** Maximální odhadovaná vzdálenost ke kraji nejbližší obce v km pro „Obydlené okolí“ (výchozí 1 km). */
  maxSettlementDistanceKm: number;
}

export const DEFAULT_AUTOFILL_SETTINGS: AutoFillSettings = {
  mountainRadiusKm: 5,
  mountainMinElevationMeters: 750,
  maxSettlementDistanceKm: 1.0,
};

export interface RoadHint {
  roadRef?: string;
  roadName?: string;
  highwayType?: string;
  isBridge?: boolean;
}

export interface ElevationAnalysis {
  centerElevationM: number | null;
  maxNearbyElevationM: number | null;
  isMountainArea: boolean;
}

export interface SettlementAnalysis {
  nearestSettlementName: string | null;
  /** Odhadovaná vzdálenost ke kraji obce v km (`0` = přímo v zástavbě). */
  distanceToEdgeKm: number | null;
  isInsideSettlement: boolean;
  isInhabited: boolean;
}

export interface ReverseGeocodeSuggestion {
  name: string;
  regionName: string;
  districtName: string;
  environment: LocationEnvironment;
  isInhabited: boolean;
  suggestedTags: string[];
  elevation: ElevationAnalysis;
  settlement: SettlementAnalysis;
}

export interface PlaceSearchResult {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
}

interface NominatimAddress {
  road?: string;
  house_number?: string;
  village?: string;
  hamlet?: string;
  town?: string;
  city?: string;
  municipality?: string;
  suburb?: string;
  quarter?: string;
  neighbourhood?: string;
  county?: string;
  state_district?: string;
  region?: string;
  state?: string;
}

interface NominatimResponse {
  display_name?: string;
  address?: NominatimAddress;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    name?: string;
    city?: string;
    county?: string;
    state?: string;
    osm_key?: string;
    osm_value?: string;
    countrycode?: string;
  };
}

/** Keš pro souřadnice středů obcí a bounding boxy okresů/krajů (šetří dotazy). */
const settlementCenterCache = new Map<string, LatLng | null>();
const areaBoundsCache = new Map<string, GeoBounds | null>();

function cleanDistrictName(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/^okres\s+/i, '').trim();
}

function extractDistrictName(addr: NominatimAddress, displayName?: string): string {
  const directCandidates = [addr.county, addr.state_district];
  for (const candidate of directCandidates) {
    if (!candidate) continue;
    const cleaned = cleanDistrictName(candidate);
    if (cleaned && !cleaned.toLowerCase().includes('kraj')) {
      return cleaned;
    }
  }

  if (displayName) {
    const match = displayName.match(/okres\s+([^,]+)/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  if (addr.city === 'Praha') return 'Praha';
  return '';
}

function resolveCzechRegion(
  addr: NominatimAddress,
  districtName: string,
  displayName?: string,
): string {
  // 1. Nejspolehlivější zdroj: 1:1 převod z okresu (77/77 okresů ČR)
  if (districtName) {
    const byDistrict = getRegionForDistrict(districtName);
    if (byDistrict) return byDistrict;
  }

  // 2. Hledej přesný název některého ze 14 krajů v polích address i v celém display_name
  const haystack = normalizeCzechText(
    [addr.state, addr.county, addr.state_district, addr.region, displayName]
      .filter(Boolean)
      .join(' | '),
  );

  for (const region of CZECH_REGIONS) {
    if (haystack.includes(normalizeCzechText(region))) {
      return region;
    }
  }

  if (addr.city === 'Praha' || haystack.includes('hlavni mesto praha')) {
    return 'Hlavní město Praha';
  }
  if (haystack.includes('vysocina')) {
    return 'Kraj Vysočina';
  }

  return '';
}

/**
 * Získá a zakešuje přibližný geografický obdélník (`GeoBounds`) daného kraje nebo okresu v ČR.
 */
export async function fetchAreaBoundingBox(queryText: string): Promise<GeoBounds | null> {
  const cacheKey = normalizeCzechText(queryText);
  if (areaBoundsCache.has(cacheKey)) {
    return areaBoundsCache.get(cacheKey) ?? null;
  }

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', `${queryText}, Česko`);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '1');
    url.searchParams.set('accept-language', 'cs');

    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) return null;
    const items = (await response.json()) as Array<{ boundingbox?: [string, string, string, string] }>;
    const box = items[0]?.boundingbox;
    if (!box || box.length !== 4) {
      areaBoundsCache.set(cacheKey, null);
      return null;
    }

    const bounds: GeoBounds = {
      minLat: Number(box[0]),
      maxLat: Number(box[1]),
      minLng: Number(box[2]),
      maxLng: Number(box[3]),
    };

    if (
      Number.isNaN(bounds.minLat) ||
      Number.isNaN(bounds.maxLat) ||
      Number.isNaN(bounds.minLng) ||
      Number.isNaN(bounds.maxLng)
    ) {
      return null;
    }

    areaBoundsCache.set(cacheKey, bounds);
    return bounds;
  } catch {
    return null;
  }
}

/**
 * Vyhledá střed zadané obce/města (zakešováno přes bezplatné Photon API) pro přesný výpočet vzdálenosti.
 */
async function lookupSettlementCenter(
  settlementName: string,
  districtName: string,
  biasCoords: LatLng,
): Promise<LatLng | null> {
  const cacheKey = normalizeCzechText(`${settlementName}|${districtName}`);
  if (settlementCenterCache.has(cacheKey)) {
    return settlementCenterCache.get(cacheKey) ?? null;
  }

  try {
    const query = districtName ? `${settlementName} ${districtName}` : settlementName;
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', query);
    url.searchParams.set('lat', String(biasCoords.lat));
    url.searchParams.set('lon', String(biasCoords.lng));
    url.searchParams.set('limit', '5');

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(4500),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as { features?: PhotonFeature[] };
    const features = data.features ?? [];

    // Upřednostni záznam typu `place` (město/vesnice) v ČR
    const placeMatch =
      features.find(
        (f) =>
          f.properties?.countrycode === 'CZ' &&
          f.properties?.osm_key === 'place' &&
          Array.isArray(f.geometry?.coordinates),
      ) ??
      features.find(
        (f) => f.properties?.countrycode === 'CZ' && Array.isArray(f.geometry?.coordinates),
      );

    const coordsArr = placeMatch?.geometry?.coordinates;
    if (!coordsArr) {
      settlementCenterCache.set(cacheKey, null);
      return null;
    }

    const result: LatLng = { lat: coordsArr[1], lng: coordsArr[0] };
    settlementCenterCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

async function analyzeSettlementProximity(
  coords: LatLng,
  addr: NominatimAddress,
  districtName: string,
  maxSettlementDistanceKm: number,
  roadHint?: RoadHint,
): Promise<SettlementAnalysis> {
  const settlementName =
    addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || null;

  // 1. Pokud jsme přímo v zástavbě (číslo popisné, čtvrť nebo městská/obecní rezidenční ulice)
  const isDirectlyBuiltUp = Boolean(
    addr.house_number ||
      addr.suburb ||
      addr.quarter ||
      addr.neighbourhood ||
      roadHint?.highwayType === 'residential',
  );

  if (isDirectlyBuiltUp) {
    return {
      nearestSettlementName: settlementName,
      distanceToEdgeKm: 0,
      isInsideSettlement: true,
      isInhabited: true,
    };
  }

  // 2. Jinak zjistíme střed nejbližší obce a spočítáme odhadovanou vzdálenost k jejímu okraji
  if (settlementName) {
    const center = await lookupSettlementCenter(settlementName, districtName, coords);
    if (center) {
      const distToCenterKm = calculateDistanceKm(coords, center);
      // Odhadovaný poloměr intravilánu podle velikosti sídla, abychom měřili vzdálenost ke kraji obce
      const estimatedRadiusKm = addr.city
        ? 1.4
        : addr.town
          ? 0.75
          : addr.village
            ? 0.35
            : 0.15;
      const distanceToEdgeKm = Number(Math.max(0, distToCenterKm - estimatedRadiusKm).toFixed(2));
      const isInsideSettlement = distanceToEdgeKm === 0;

      return {
        nearestSettlementName: settlementName,
        distanceToEdgeKm,
        isInsideSettlement,
        isInhabited: distanceToEdgeKm <= maxSettlementDistanceKm,
      };
    }
  }

  // Záložní odhad, pokud lookup selhal
  const fallbackInhabited = Boolean(addr.road && (addr.city || addr.town || addr.village));
  return {
    nearestSettlementName: settlementName,
    distanceToEdgeKm: null,
    isInsideSettlement: false,
    isInhabited: fallbackInhabited,
  };
}

/**
 * Vygeneruje 17bodovou kruhovou mřížku (střed + 8 bodů v polovině poloměru + 8 bodů na okraji)
 * pro zjištění nejvyššího bodu v okolí jedním voláním Open-Meteo Elevation API.
 */
function buildRadialSamplePoints(center: LatLng, radiusKm: number): LatLng[] {
  const points: LatLng[] = [center];
  if (radiusKm <= 0) return points;

  const latPerKm = 1 / 111.32;
  const lngPerKm = 1 / (111.32 * Math.cos((center.lat * Math.PI) / 180));

  const rings = [radiusKm * 0.5, radiusKm];
  for (const distKm of rings) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      points.push({
        lat: Number((center.lat + Math.cos(angle) * distKm * latPerKm).toFixed(5)),
        lng: Number((center.lng + Math.sin(angle) * distKm * lngPerKm).toFixed(5)),
      });
    }
  }

  return points;
}

/**
 * Zjistí nadmořskou výšku bodu i maximum v okolním okruhu (1 HTTP dotaz, zdarma přes Open-Meteo).
 */
export async function analyzeNearbyElevation(
  coords: LatLng,
  radiusKm: number,
  minElevationMeters: number,
): Promise<ElevationAnalysis> {
  try {
    const samplePoints = buildRadialSamplePoints(coords, radiusKm);
    const lats = samplePoints.map((p) => p.lat).join(',');
    const lngs = samplePoints.map((p) => p.lng).join(',');

    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) {
      return { centerElevationM: null, maxNearbyElevationM: null, isMountainArea: false };
    }

    const data = (await response.json()) as { elevation?: number[] };
    const values = (data.elevation ?? []).filter(
      (val): val is number => typeof val === 'number' && !Number.isNaN(val),
    );

    if (values.length === 0) {
      return { centerElevationM: null, maxNearbyElevationM: null, isMountainArea: false };
    }

    const centerElevationM = Math.round(values[0]);
    const maxNearbyElevationM = Math.round(Math.max(...values));

    return {
      centerElevationM,
      maxNearbyElevationM,
      isMountainArea: maxNearbyElevationM >= minElevationMeters,
    };
  } catch {
    return { centerElevationM: null, maxNearbyElevationM: null, isMountainArea: false };
  }
}

/**
 * Bezplatné reverzní geokódování (OSM Nominatim) + 17bodová analýza výšky (Open-Meteo)
 * + přesný výpočet vzdálenosti k nejbližší obci (Photon + Haversine).
 */
export async function reverseGeocodeCzech(
  coords: LatLng,
  settings: AutoFillSettings = DEFAULT_AUTOFILL_SETTINGS,
  roadHint?: RoadHint,
): Promise<ReverseGeocodeSuggestion> {
  const nominatimUrl = new URL('https://nominatim.openstreetmap.org/reverse');
  nominatimUrl.searchParams.set('format', 'jsonv2');
  nominatimUrl.searchParams.set('lat', String(coords.lat));
  nominatimUrl.searchParams.set('lon', String(coords.lng));
  nominatimUrl.searchParams.set('accept-language', 'cs');
  nominatimUrl.searchParams.set('addressdetails', '1');
  nominatimUrl.searchParams.set('zoom', '18');

  const [nominatimRes, elevation] = await Promise.all([
    fetch(nominatimUrl.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    }),
    analyzeNearbyElevation(coords, settings.mountainRadiusKm, settings.mountainMinElevationMeters),
  ]);

  if (!nominatimRes.ok) {
    throw new Error(`Geokódování selhalo (HTTP ${nominatimRes.status}).`);
  }

  const data = (await nominatimRes.json()) as NominatimResponse;
  const addr = data.address ?? {};

  const districtName = extractDistrictName(addr, data.display_name);
  const regionName = resolveCzechRegion(addr, districtName, data.display_name);

  const settlement = await analyzeSettlementProximity(
    coords,
    addr,
    districtName,
    settings.maxSettlementDistanceKm,
    roadHint,
  );

  const settlementLabel = settlement.nearestSettlementName ?? '';
  const roadLabel =
    roadHint?.roadRef && roadHint?.roadName && !roadHint.roadName.includes(roadHint.roadRef)
      ? `${roadHint.roadName} (${roadHint.roadRef})`
      : roadHint?.roadRef
        ? `silnice ${roadHint.roadRef}`
        : addr.road || roadHint?.roadName || '';

  const name =
    settlementLabel && roadLabel
      ? `${settlementLabel} – ${roadLabel}`
      : settlementLabel ||
        roadLabel ||
        data.display_name?.split(',')[0]?.trim() ||
        'Neznámá lokace';

  // Prostředí: Hory mají prioritu podle prahu výšky v okolí; jinak město / vesnice / venkov
  let environment: LocationEnvironment = 'countryside';
  if (elevation.isMountainArea) {
    environment = 'mountains';
  } else if (settlement.isInhabited && (addr.city || addr.town)) {
    environment = 'city';
  } else if (settlement.isInhabited && (addr.village || addr.hamlet)) {
    environment = 'village';
  } else if (!settlement.isInhabited) {
    environment = 'countryside';
  }

  const suggestedTags = new Set<string>(['silnice']);
  if (roadHint?.roadRef?.startsWith('D')) {
    suggestedTags.add('dalnice');
  } else if (roadHint?.roadRef?.startsWith('I/') || roadHint?.highwayType === 'primary') {
    suggestedTags.add('hlavni-tah');
  }
  if (roadHint?.isBridge) {
    suggestedTags.add('most');
  }

  return {
    name,
    regionName,
    districtName,
    environment,
    isInhabited: settlement.isInhabited,
    suggestedTags: Array.from(suggestedTags),
    elevation,
    settlement,
  };
}

const OSM_VALUE_LABELS: Record<string, string> = {
  peak: 'vrchol',
  city: 'město',
  town: 'město',
  village: 'obec',
  hamlet: 'osada',
  suburb: 'část obce',
  station: 'stanice',
  bus_stop: 'zastávka',
  castle: 'hrad / zámek',
  restaurant: 'restaurace',
  hotel: 'hotel',
  alpine_hut: 'horská chata',
  viewpoint: 'vyhlídka',
  reservoir: 'přehrada',
  dam: 'hráz',
  residential: 'ulice',
  primary: 'silnice I. třídy',
  secondary: 'silnice II. třídy',
  tertiary: 'silnice III. třídy',
};

/**
 * Rychlé bezplatné vyhledávání míst v ČR (vrcholy, obce, ulice, památky) pro přesun 2D mapy v administraci.
 * Primárně používá OSM Photon API (~80 ms, 0 kreditů Mapy.com) s fallbackem na OSM Nominatim.
 */
export async function searchCzechPlaces(rawQuery: string): Promise<PlaceSearchResult[]> {
  const query = rawQuery.trim();
  if (query.length < 2) return [];

  // 1. Primární: Photon API se zaměřením na střed ČR (bounding box ČR: 12.09,48.55,18.87,51.06)
  try {
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', query);
    url.searchParams.set('bbox', '12.09,48.55,18.87,51.06');
    url.searchParams.set('limit', '12');

    const response = await fetch(url.toString(), { signal: AbortSignal.timeout(4500) });
    if (response.ok) {
      const data = (await response.json()) as { features?: PhotonFeature[] };
      const results: PlaceSearchResult[] = [];
      const seenKeys = new Set<string>();

      for (const [index, feature] of (data.features ?? []).entries()) {
        const coords = feature.geometry?.coordinates;
        const props = feature.properties;
        if (!coords || !props?.name) continue;
        if (props.countrycode && props.countrycode.toUpperCase() !== 'CZ') continue;

        const lat = Number(coords[1].toFixed(6));
        const lng = Number(coords[0].toFixed(6));
        const typeLabel = props.osm_value ? OSM_VALUE_LABELS[props.osm_value] : undefined;

        // Sloučí duplicitní záznamy se stejným názvem a typem na téměř shodných souřadnicích
        const dedupKey = `${normalizeCzechText(props.name)}|${typeLabel ?? ''}|${lat.toFixed(2)},${lng.toFixed(2)}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        const locationParts = [props.city, props.county, props.state].filter(
          (part): part is string => Boolean(part && part !== props.name),
        );
        const subtitle = [typeLabel, ...locationParts].filter(Boolean).join(' • ');

        results.push({
          id: `${props.osm_id ?? index}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
          name: props.name,
          subtitle: subtitle || 'Česká republika',
          lat,
          lng,
        });
      }

      if (results.length > 0) {
        return results.slice(0, 6);
      }
    }
  } catch {
    // fallback na Nominatim níže
  }

  // 2. Fallback: Nominatim Search omezený na ČR (`countrycodes=cz`)
  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', query);
    url.searchParams.set('countrycodes', 'cz');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '6');
    url.searchParams.set('accept-language', 'cs');

    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5500),
    });

    if (!response.ok) return [];
    const items = (await response.json()) as Array<{
      place_id: number;
      name?: string;
      display_name: string;
      lat: string;
      lon: string;
    }>;

    return items.map((item) => {
      const parts = item.display_name.split(',').map((s) => s.trim());
      const title = item.name?.trim() || parts[0] || query;
      const subtitle = parts.slice(1, 4).join(', ');
      return {
        id: String(item.place_id),
        name: title,
        subtitle: subtitle || 'Česká republika',
        lat: Number(Number(item.lat).toFixed(6)),
        lng: Number(Number(item.lon).toFixed(6)),
      };
    });
  } catch {
    return [];
  }
}
