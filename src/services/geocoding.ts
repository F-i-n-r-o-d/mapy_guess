import type { LatLng, LocationEnvironment } from '../types/game';
import { CZECH_REGIONS } from '../utils/czechRandom';

export interface MountainDetectionSettings {
  /** Poloměr v km kolem bodu, ve kterém hledáme vrcholy/vyvýšeniny (výchozí 5 km). */
  radiusKm: number;
  /** Minimální nadmořská výška v metrech, nad kterou se oblast označí jako Hory (výchozí 750 m). */
  minElevationMeters: number;
}

export const DEFAULT_MOUNTAIN_SETTINGS: MountainDetectionSettings = {
  radiusKm: 5,
  minElevationMeters: 750,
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

export interface ReverseGeocodeSuggestion {
  name: string;
  regionName: string;
  districtName: string;
  environment: LocationEnvironment;
  isInhabited: boolean;
  suggestedTags: string[];
  elevation: ElevationAnalysis;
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
  county?: string;
  state_district?: string;
  region?: string;
  state?: string;
}

interface NominatimResponse {
  display_name?: string;
  address?: NominatimAddress;
}

/** Kompletní 1:1 převodník všech 77 českých okresů -> oficiální kraj (řeší omezení OSM Nominatim). */
const DISTRICT_TO_REGION: Record<string, string> = {
  // Hlavní město Praha
  praha: 'Hlavní město Praha',
  // Středočeský kraj
  benesov: 'Středočeský kraj',
  beroun: 'Středočeský kraj',
  kladno: 'Středočeský kraj',
  kolin: 'Středočeský kraj',
  'kutna hora': 'Středočeský kraj',
  melnik: 'Středočeský kraj',
  'mlada boleslav': 'Středočeský kraj',
  nymburk: 'Středočeský kraj',
  'praha-vychod': 'Středočeský kraj',
  'praha-zapad': 'Středočeský kraj',
  pribram: 'Středočeský kraj',
  rakovnik: 'Středočeský kraj',
  // Jihočeský kraj
  'ceske budejovice': 'Jihočeský kraj',
  'cesky krumlov': 'Jihočeský kraj',
  'jindrichuv hradec': 'Jihočeský kraj',
  pisek: 'Jihočeský kraj',
  prachatice: 'Jihočeský kraj',
  strakonice: 'Jihočeský kraj',
  tabor: 'Jihočeský kraj',
  // Plzeňský kraj
  domazlice: 'Plzeňský kraj',
  klatovy: 'Plzeňský kraj',
  'plzen-jih': 'Plzeňský kraj',
  'plzen-mesto': 'Plzeňský kraj',
  'plzen-sever': 'Plzeňský kraj',
  rokycany: 'Plzeňský kraj',
  tachov: 'Plzeňský kraj',
  // Karlovarský kraj
  cheb: 'Karlovarský kraj',
  'karlovy vary': 'Karlovarský kraj',
  sokolov: 'Karlovarský kraj',
  // Ústecký kraj
  decin: 'Ústecký kraj',
  chomutov: 'Ústecký kraj',
  litomerice: 'Ústecký kraj',
  louny: 'Ústecký kraj',
  most: 'Ústecký kraj',
  teplice: 'Ústecký kraj',
  'usti nad labem': 'Ústecký kraj',
  // Liberecký kraj
  'ceska lipa': 'Liberecký kraj',
  'jablonec nad nisou': 'Liberecký kraj',
  liberec: 'Liberecký kraj',
  semily: 'Liberecký kraj',
  // Královéhradecký kraj
  'hradec kralove': 'Královéhradecký kraj',
  jicin: 'Královéhradecký kraj',
  nachod: 'Královéhradecký kraj',
  'rychnov nad kneznou': 'Královéhradecký kraj',
  trutnov: 'Královéhradecký kraj',
  // Pardubický kraj
  chrudim: 'Pardubický kraj',
  pardubice: 'Pardubický kraj',
  svitavy: 'Pardubický kraj',
  'usti nad orlici': 'Pardubický kraj',
  // Kraj Vysočina
  'havlickuv brod': 'Kraj Vysočina',
  jihlava: 'Kraj Vysočina',
  pelhrimov: 'Kraj Vysočina',
  trebic: 'Kraj Vysočina',
  'zdar nad sazavou': 'Kraj Vysočina',
  // Jihomoravský kraj
  blansko: 'Jihomoravský kraj',
  'brno-mesto': 'Jihomoravský kraj',
  'brno-venkov': 'Jihomoravský kraj',
  breclav: 'Jihomoravský kraj',
  hodonin: 'Jihomoravský kraj',
  vyskov: 'Jihomoravský kraj',
  znojmo: 'Jihomoravský kraj',
  // Olomoucký kraj
  jesenik: 'Olomoucký kraj',
  olomouc: 'Olomoucký kraj',
  prostejov: 'Olomoucký kraj',
  prerov: 'Olomoucký kraj',
  sumperk: 'Olomoucký kraj',
  // Zlínský kraj
  kromeriz: 'Zlínský kraj',
  'uherske hradiste': 'Zlínský kraj',
  vsetin: 'Zlínský kraj',
  zlin: 'Zlínský kraj',
  // Moravskoslezský kraj
  bruntal: 'Moravskoslezský kraj',
  'frydek-mistek': 'Moravskoslezský kraj',
  karvina: 'Moravskoslezský kraj',
  'novy jicin': 'Moravskoslezský kraj',
  opava: 'Moravskoslezský kraj',
  'ostrava-mesto': 'Moravskoslezský kraj',
};

function stripDiacriticsLower(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function cleanDistrictName(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/^okres\s+/i, '').trim();
}

function extractDistrictName(addr: NominatimAddress, displayName?: string): string {
  // 1. Zkus přímá pole z address
  const directCandidates = [addr.county, addr.state_district];
  for (const candidate of directCandidates) {
    if (!candidate) continue;
    const cleaned = cleanDistrictName(candidate);
    // Ignoruj, pokud jde o samotný kraj místo okresu
    if (cleaned && !cleaned.toLowerCase().includes('kraj')) {
      return cleaned;
    }
  }

  // 2. Zkus najít „okres <Název>“ přímo v display_name (velmi časté v ČR!)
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
  // 1. Nejspolehlivější zdroj: přímý převod z okresu (77/77 okresů ČR)
  if (districtName) {
    const byDistrict = DISTRICT_TO_REGION[stripDiacriticsLower(districtName)];
    if (byDistrict) return byDistrict;
  }

  // 2. Hledej přesný název některého ze 14 krajů v polích address i v celém display_name
  const haystack = stripDiacriticsLower(
    [addr.state, addr.county, addr.state_district, addr.region, displayName]
      .filter(Boolean)
      .join(' | '),
  );

  for (const region of CZECH_REGIONS) {
    if (haystack.includes(stripDiacriticsLower(region))) {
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
  settings: MountainDetectionSettings = DEFAULT_MOUNTAIN_SETTINGS,
): Promise<ElevationAnalysis> {
  try {
    const samplePoints = buildRadialSamplePoints(coords, settings.radiusKm);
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
      isMountainArea: maxNearbyElevationM >= settings.minElevationMeters,
    };
  } catch {
    return { centerElevationM: null, maxNearbyElevationM: null, isMountainArea: false };
  }
}

/**
 * Bezplatné reverzní geokódování (OSM Nominatim) + analýza nadmořské výšky okolí (Open-Meteo).
 */
export async function reverseGeocodeCzech(
  coords: LatLng,
  mountainSettings: MountainDetectionSettings = DEFAULT_MOUNTAIN_SETTINGS,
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
    analyzeNearbyElevation(coords, mountainSettings),
  ]);

  if (!nominatimRes.ok) {
    throw new Error(`Geokódování selhalo (HTTP ${nominatimRes.status}).`);
  }

  const data = (await nominatimRes.json()) as NominatimResponse;
  const addr = data.address ?? {};

  const settlement =
    addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || '';
  const roadLabel =
    roadHint?.roadRef && roadHint?.roadName && !roadHint.roadName.includes(roadHint.roadRef)
      ? `${roadHint.roadName} (${roadHint.roadRef})`
      : roadHint?.roadRef
        ? `silnice ${roadHint.roadRef}`
        : addr.road || roadHint?.roadName || '';

  const name =
    settlement && roadLabel
      ? `${settlement} – ${roadLabel}`
      : settlement || roadLabel || data.display_name?.split(',')[0]?.trim() || 'Neznámá lokace';

  const districtName = extractDistrictName(addr, data.display_name);
  const regionName = resolveCzechRegion(addr, districtName, data.display_name);

  // Obydlenost: pokud je bod přímo v obci/ulici s domy nebo jde o rezidenční komunikaci
  const isInhabited = Boolean(
    addr.house_number ||
      addr.suburb ||
      roadHint?.highwayType === 'residential' ||
      (addr.road && (addr.city || addr.town || addr.village)),
  );

  // Prostředí: pokud v nastaveném okruhu existuje bod nad prahovou výškou -> Hory
  let environment: LocationEnvironment = 'countryside';
  if (elevation.isMountainArea) {
    environment = 'mountains';
  } else if (addr.city || addr.town) {
    environment = 'city';
  } else if (addr.village || addr.hamlet) {
    environment = 'village';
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
    isInhabited,
    suggestedTags: Array.from(suggestedTags),
    elevation,
  };
}
