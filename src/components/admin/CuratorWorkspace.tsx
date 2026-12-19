import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Dice5,
  ExternalLink,
  Home,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Mountain,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Target,
  X,
} from 'lucide-react';
import { DEFAULT_REGION_CODE, getRegionConfig } from '../../config/regions';
import { createTagAdmin, saveLocationAdmin } from '../../services/adminRepository';
import {
  DEFAULT_AUTOFILL_SETTINGS,
  reverseGeocodeCzech,
  searchCzechPlaces,
  type AutoFillSettings,
  type ElevationAnalysis,
  type PlaceSearchResult,
  type ReverseGeocodeSuggestion,
  type RoadHint,
  type SettlementAnalysis,
} from '../../services/geocoding';
import {
  discoverTargetedCzechRoadPoint,
  type InhabitedGeneratorMode,
} from '../../services/roadDiscovery';
import type {
  GameLocation,
  LatLng,
  LocationDifficulty,
  LocationEnvironment,
  LocationStatus,
  LocationTag,
} from '../../types/game';
import {
  ALL_CZECH_DISTRICTS,
  CZECH_DISTRICTS_BY_REGION,
  CZECH_REGIONS,
  getRegionForDistrict,
  type CzechRegionName,
} from '../../utils/czechRandom';
import { targetMarkerIcon } from '../../utils/mapIcons';
import { parseStreetViewInput } from '../../utils/streetViewUrl';
import { normalizeTagSlug } from '../../utils/tags';
import { MapyLogoBadge, MapyTileLayer } from '../MapyTileLayer';

interface CuratorWorkspaceProps {
  mapyApiKey: string;
  googleMapsApiKey: string;
  availableTags: LocationTag[];
  editingLocation: GameLocation | null;
  onCancelEdit: () => void;
  onSavedLocation: (saved: GameLocation) => void;
  onTagCreated: (tag: LocationTag) => void;
}

interface CuratorPreferences {
  autoFillMetadata: boolean;
  mountainRadiusKm: number;
  mountainMinElevationMeters: number;
  maxSettlementDistanceKm: number;
  generatorRegionName: string | null;
  generatorDistrictName: string | null;
  generatorEnvironment: LocationEnvironment | null;
  generatorInhabitedMode: InhabitedGeneratorMode;
}

interface MapFlyTarget {
  lat: number;
  lng: number;
  zoom: number;
  nonce: number;
}

const PREFS_STORAGE_KEY = 'mapyguess_curator_prefs_v2';

const DEFAULT_PREFS: CuratorPreferences = {
  autoFillMetadata: true,
  mountainRadiusKm: DEFAULT_AUTOFILL_SETTINGS.mountainRadiusKm,
  mountainMinElevationMeters: DEFAULT_AUTOFILL_SETTINGS.mountainMinElevationMeters,
  maxSettlementDistanceKm: DEFAULT_AUTOFILL_SETTINGS.maxSettlementDistanceKm,
  generatorRegionName: null,
  generatorDistrictName: null,
  generatorEnvironment: null,
  generatorInhabitedMode: 'inhabited',
};

function loadCuratorPrefs(): CuratorPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<CuratorPreferences>;

    const rawEnv = parsed.generatorEnvironment;
    const generatorEnvironment: LocationEnvironment | null =
      rawEnv === 'city' ||
      rawEnv === 'village' ||
      rawEnv === 'mountains' ||
      rawEnv === 'countryside'
        ? rawEnv
        : null;

    const rawInh = parsed.generatorInhabitedMode;
    const generatorInhabitedMode: InhabitedGeneratorMode =
      rawInh === 'any' || rawInh === 'inhabited' || rawInh === 'remote'
        ? rawInh
        : DEFAULT_PREFS.generatorInhabitedMode;

    return {
      autoFillMetadata:
        typeof parsed.autoFillMetadata === 'boolean'
          ? parsed.autoFillMetadata
          : DEFAULT_PREFS.autoFillMetadata,
      mountainRadiusKm:
        typeof parsed.mountainRadiusKm === 'number' && parsed.mountainRadiusKm >= 0
          ? parsed.mountainRadiusKm
          : DEFAULT_PREFS.mountainRadiusKm,
      mountainMinElevationMeters:
        typeof parsed.mountainMinElevationMeters === 'number' &&
        parsed.mountainMinElevationMeters >= 200
          ? parsed.mountainMinElevationMeters
          : DEFAULT_PREFS.mountainMinElevationMeters,
      maxSettlementDistanceKm:
        typeof parsed.maxSettlementDistanceKm === 'number' && parsed.maxSettlementDistanceKm >= 0
          ? parsed.maxSettlementDistanceKm
          : DEFAULT_PREFS.maxSettlementDistanceKm,
      generatorRegionName:
        typeof parsed.generatorRegionName === 'string' && parsed.generatorRegionName
          ? parsed.generatorRegionName
          : null,
      generatorDistrictName:
        typeof parsed.generatorDistrictName === 'string' && parsed.generatorDistrictName
          ? parsed.generatorDistrictName
          : null,
      generatorEnvironment,
      generatorInhabitedMode,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

const ENVIRONMENT_ITEMS: { value: LocationEnvironment; label: string }[] = [
  { value: 'city', label: 'Město' },
  { value: 'village', label: 'Vesnice' },
  { value: 'mountains', label: 'Hory' },
  { value: 'countryside', label: 'Venkov' },
];

const DIFFICULTY_ITEMS: { value: LocationDifficulty; label: string }[] = [
  { value: 'easy', label: 'Lehká' },
  { value: 'medium', label: 'Střední' },
  { value: 'hard', label: 'Těžká' },
];

function MapClickPicker({ onPick }: { onPick: (coords: LatLng) => void }) {
  useMapEvents({
    click(event) {
      onPick({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

function MapViewportController({
  coords,
  flyTarget,
}: {
  coords: LatLng;
  flyTarget: MapFlyTarget | null;
}) {
  const map = useMap();

  // Pohlídá změnu velikosti kontejneru (např. změna šířky okna)
  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  // Posun mapy na nový špendlík (při generování / kliknutí / editaci)
  useEffect(() => {
    map.panTo([coords.lat, coords.lng], { animate: true });
  }, [map, coords.lat, coords.lng]);

  // Plynulé přiblížení mapy při výběru výsledku z vyhledávání (bez změny špendlíku)
  useEffect(() => {
    if (!flyTarget) return;
    map.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom, { duration: 0.7 });
  }, [map, flyTarget]);

  return null;
}

export function CuratorWorkspace({
  mapyApiKey,
  googleMapsApiKey,
  availableTags,
  editingLocation,
  onCancelEdit,
  onSavedLocation,
  onTagCreated,
}: CuratorWorkspaceProps) {
  const regionConfig = useMemo(() => getRegionConfig(DEFAULT_REGION_CODE), []);

  const [prefs, setPrefs] = useState<CuratorPreferences>(() => loadCuratorPrefs());
  const [showThresholdsPanel, setShowThresholdsPanel] = useState(false);
  const [showAdvancedCamera, setShowAdvancedCamera] = useState(false);

  const [coords, setCoords] = useState<LatLng>(regionConfig.center);
  const [mapFlyTarget, setMapFlyTarget] = useState<MapFlyTarget | null>(null);
  const [name, setName] = useState('');
  const [regionName, setRegionName] = useState<string>(CZECH_REGIONS[0]);
  const [districtName, setDistrictName] = useState('');
  const [environment, setEnvironment] = useState<LocationEnvironment>('countryside');
  const [difficulty, setDifficulty] = useState<LocationDifficulty>('medium');
  const [isInhabited, setIsInhabited] = useState(true);
  const [heading, setHeading] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [pano, setPano] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['silnice']);
  const [elevationInfo, setElevationInfo] = useState<ElevationAnalysis | null>(null);
  const [settlementInfo, setSettlementInfo] = useState<SettlementAnalysis | null>(null);

  // Vyhledávání míst na 2D mapě (např. „Medvědín“)
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [mapSearchResults, setMapSearchResults] = useState<PlaceSearchResult[]>([]);
  const [isSearchingMap, setIsSearchingMap] = useState(false);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const suppressNextSearchRef = useRef(false);

  const [urlInput, setUrlInput] = useState('');
  const [newTagLabel, setNewTagLabel] = useState('');
  const [isDiscoveringRoad, setIsDiscoveringRoad] = useState(false);
  const [discoveryStatus, setDiscoveryStatus] = useState('Hledám sjízdnou silnici…');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [viewResetCount, setViewResetCount] = useState(0);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const geocodeReqIdRef = useRef(0);
  const hasAutoInitializedRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignoruj chyby storage
    }
  }, [prefs]);

  // Zavře dropdown vyhledávání při kliknutí mimo
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setIsSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced vyhledávání míst v ČR pro rychlý přesun mapy
  useEffect(() => {
    if (suppressNextSearchRef.current) {
      suppressNextSearchRef.current = false;
      return;
    }

    const trimmed = mapSearchQuery.trim();
    if (trimmed.length < 2) {
      setMapSearchResults([]);
      setIsSearchingMap(false);
      return;
    }

    let cancelled = false;
    setIsSearchingMap(true);

    const timerId = window.setTimeout(async () => {
      const results = await searchCzechPlaces(trimmed);
      if (cancelled) return;
      setMapSearchResults(results);
      setIsSearchingMap(false);
      setIsSearchDropdownOpen(true);
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [mapSearchQuery]);

  const handleSelectSearchResult = (place: PlaceSearchResult) => {
    suppressNextSearchRef.current = true;
    setMapFlyTarget({
      lat: place.lat,
      lng: place.lng,
      zoom: 14,
      nonce: Date.now(),
    });
    setMapSearchQuery(place.name);
    setMapSearchResults([]);
    setIsSearchDropdownOpen(false);
  };

  const availableTagSlugs = useMemo(
    () => new Set(availableTags.map((t) => t.slug)),
    [availableTags],
  );

  const generatorDistrictOptions = useMemo(() => {
    if (
      prefs.generatorRegionName &&
      prefs.generatorRegionName in CZECH_DISTRICTS_BY_REGION
    ) {
      return CZECH_DISTRICTS_BY_REGION[prefs.generatorRegionName as CzechRegionName];
    }
    return ALL_CZECH_DISTRICTS;
  }, [prefs.generatorRegionName]);

  const autoFillSettings: AutoFillSettings = useMemo(
    () => ({
      mountainRadiusKm: prefs.mountainRadiusKm,
      mountainMinElevationMeters: prefs.mountainMinElevationMeters,
      maxSettlementDistanceKm: prefs.maxSettlementDistanceKm,
    }),
    [prefs.mountainRadiusKm, prefs.mountainMinElevationMeters, prefs.maxSettlementDistanceKm],
  );

  const applySuggestionToForm = useCallback(
    (suggestion: ReverseGeocodeSuggestion) => {
      setName(suggestion.name);
      if (suggestion.regionName) setRegionName(suggestion.regionName);
      setDistrictName(suggestion.districtName);
      setEnvironment(suggestion.environment);
      setIsInhabited(suggestion.isInhabited);
      setElevationInfo(suggestion.elevation);
      setSettlementInfo(suggestion.settlement);

      const validTags = suggestion.suggestedTags.filter((slug) => availableTagSlugs.has(slug));
      if (validTags.length > 0) {
        setSelectedTags(validTags);
      }
    },
    [availableTagSlugs],
  );

  const runMetadataAutofill = useCallback(
    async (targetCoords: LatLng, roadHint?: RoadHint) => {
      const reqId = ++geocodeReqIdRef.current;
      setIsGeocoding(true);

      try {
        const suggestion = await reverseGeocodeCzech(targetCoords, autoFillSettings, roadHint);
        if (geocodeReqIdRef.current !== reqId) return;
        applySuggestionToForm(suggestion);
      } catch (error) {
        if (geocodeReqIdRef.current !== reqId) return;
        setFeedback({
          type: 'error',
          text:
            error instanceof Error
              ? `Automatické předvyplnění selhalo: ${error.message}`
              : 'Nepodařilo se načíst metadata z GPS.',
        });
      } finally {
        if (geocodeReqIdRef.current === reqId) {
          setIsGeocoding(false);
        }
      }
    },
    [autoFillSettings, applySuggestionToForm],
  );

  const handlePickRandomRoad = useCallback(async () => {
    if (editingLocation) onCancelEdit();
    geocodeReqIdRef.current += 1;
    setIsDiscoveringRoad(true);
    setDiscoveryStatus('Hledám vhodnou českou silnici…');
    setFeedback(null);
    setElevationInfo(null);
    setSettlementInfo(null);

    try {
      const result = await discoverTargetedCzechRoadPoint(
        {
          regionName: prefs.generatorRegionName,
          districtName: prefs.generatorDistrictName,
          environment: prefs.generatorEnvironment,
          inhabitedMode: prefs.generatorInhabitedMode,
          settings: autoFillSettings,
        },
        (statusText) => setDiscoveryStatus(statusText),
      );

      setCoords(result.point.coords);
      setHeading(result.point.heading);
      setPitch(0);
      setPano('');

      if (result.suggestion && prefs.autoFillMetadata) {
        applySuggestionToForm(result.suggestion);
      } else {
        setName('');
        setDistrictName('');
      }

      if (!result.point.snappedToRoad) {
        setFeedback({
          type: 'error',
          text: 'Nepodařilo se přichytit bod na silnici (OSRM dočasně nedostupné) – zobrazen záložní bod.',
        });
      } else if (!result.matchedAllCriteria && result.unmatchedReasons.length > 0) {
        setFeedback({
          type: 'warning',
          text: `Za ${result.attemptsUsed} pokusů se nepodařilo splnit vše (${result.unmatchedReasons.join(', ')}) – zobrazen nejbližší nalezený bod.`,
        });
      }
    } finally {
      setIsDiscoveringRoad(false);
    }
  }, [
    editingLocation,
    onCancelEdit,
    prefs.generatorRegionName,
    prefs.generatorDistrictName,
    prefs.generatorEnvironment,
    prefs.generatorInhabitedMode,
    prefs.autoFillMetadata,
    autoFillSettings,
    applySuggestionToForm,
  ]);

  useEffect(() => {
    if (editingLocation || hasAutoInitializedRef.current) return;
    hasAutoInitializedRef.current = true;
    void handlePickRandomRoad();
  }, [editingLocation, handlePickRandomRoad]);

  useEffect(() => {
    if (!editingLocation) return;

    geocodeReqIdRef.current += 1;
    setCoords({ lat: editingLocation.lat, lng: editingLocation.lng });
    setName(editingLocation.name);
    setRegionName(editingLocation.regionName || CZECH_REGIONS[0]);
    setDistrictName(editingLocation.districtName ?? '');
    setEnvironment(editingLocation.environment);
    setDifficulty(editingLocation.difficulty);
    setIsInhabited(editingLocation.isInhabited);
    setHeading(editingLocation.heading ?? 0);
    setPitch(editingLocation.pitch ?? 0);
    setPano(editingLocation.pano ?? '');
    setSelectedTags(editingLocation.tags);
    setElevationInfo(null);
    setSettlementInfo(null);
    setFeedback(null);
  }, [editingLocation]);

  const streetViewUrl = useMemo(() => {
    const params = new URLSearchParams({
      key: googleMapsApiKey,
      location: `${coords.lat},${coords.lng}`,
      heading: String(heading),
      pitch: String(pitch),
      fov: '90',
    });
    if (pano.trim()) {
      params.set('pano', pano.trim());
    }
    return `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;
  }, [googleMapsApiKey, coords.lat, coords.lng, heading, pitch, pano]);

  const googleMapsExternalUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${coords.lat},${coords.lng}&heading=${heading}`;

  const previewNewTagSlug = normalizeTagSlug(newTagLabel);
  const duplicateTag = availableTags.find((t) => t.slug === previewNewTagSlug);

  const hasCustomGeneratorCriteria =
    prefs.generatorRegionName !== null ||
    prefs.generatorDistrictName !== null ||
    prefs.generatorEnvironment !== null ||
    prefs.generatorInhabitedMode !== 'inhabited';

  const handleGeneratorRegionChange = (nextRegion: string) => {
    const regionVal = nextRegion || null;
    setPrefs((prev) => {
      let nextDistrict = prev.generatorDistrictName;
      if (regionVal && nextDistrict) {
        const expectedRegion = getRegionForDistrict(nextDistrict);
        if (expectedRegion !== regionVal) {
          nextDistrict = null;
        }
      }
      return {
        ...prev,
        generatorRegionName: regionVal,
        generatorDistrictName: nextDistrict,
      };
    });
  };

  const handleGeneratorDistrictChange = (nextDistrict: string) => {
    const districtVal = nextDistrict || null;
    setPrefs((prev) => ({
      ...prev,
      generatorDistrictName: districtVal,
      generatorRegionName: districtVal
        ? (getRegionForDistrict(districtVal) ?? prev.generatorRegionName)
        : prev.generatorRegionName,
    }));
  };

  const resetGeneratorCriteria = () => {
    setPrefs((prev) => ({
      ...prev,
      generatorRegionName: null,
      generatorDistrictName: null,
      generatorEnvironment: null,
      generatorInhabitedMode: 'inhabited',
    }));
  };

  const handleMapClick = (nextCoords: LatLng) => {
    setCoords(nextCoords);
    setPano('');
    setElevationInfo(null);
    setSettlementInfo(null);
    setFeedback(null);

    if (prefs.autoFillMetadata) {
      void runMetadataAutofill(nextCoords);
    }
  };

  const handleParseUrl = () => {
    const parsed = parseStreetViewInput(urlInput);
    if (!parsed) {
      setFeedback({
        type: 'error',
        text: 'Nepodařilo se rozpoznat Google Maps Street View odkaz ani GPS souřadnice.',
      });
      return;
    }

    const nextCoords = { lat: parsed.lat, lng: parsed.lng };
    setCoords(nextCoords);
    if (parsed.heading !== undefined) setHeading(parsed.heading);
    if (parsed.pitch !== undefined) setPitch(parsed.pitch);
    setPano(parsed.pano ?? '');
    setUrlInput('');
    setElevationInfo(null);
    setSettlementInfo(null);
    setFeedback({
      type: 'success',
      text: parsed.pano
        ? 'Načteno ze Street View odkazu včetně přesného zámku panoramatu (Pano ID).'
        : 'Souřadnice načteny – předvyplňuji metadata…',
    });

    if (prefs.autoFillMetadata) {
      void runMetadataAutofill(nextCoords);
    }
  };

  const toggleTag = (slug: string) => {
    setSelectedTags((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug],
    );
  };

  const handleCreateTag = async () => {
    if (!previewNewTagSlug || duplicateTag) return;

    setIsCreatingTag(true);
    setFeedback(null);
    try {
      const created = await createTagAdmin(newTagLabel, availableTags);
      onTagCreated(created);
      setSelectedTags((prev) => (prev.includes(created.slug) ? prev : [...prev, created.slug]));
      setNewTagLabel('');
      setFeedback({
        type: 'success',
        text: `Nový tag „${created.label}“ (${created.slug}) byl přidán do číselníku.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Nepodařilo se vytvořit tag.',
      });
    } finally {
      setIsCreatingTag(false);
    }
  };

  const handleSave = async (status: LocationStatus) => {
    if (!name.trim()) {
      setFeedback({
        type: 'error',
        text: 'Vyplň prosím název lokace (můžeš použít tlačítko „Přepočítat z GPS“).',
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      const saved = await saveLocationAdmin({
        id: editingLocation?.id,
        countryCode: DEFAULT_REGION_CODE,
        name: name.trim(),
        regionName,
        districtName: districtName.trim(),
        environment,
        difficulty,
        isInhabited,
        tags: selectedTags,
        status,
        source: editingLocation?.source ?? 'curator',
        createdAt: editingLocation?.createdAt,
        lat: coords.lat,
        lng: coords.lng,
        heading,
        pitch,
        fov: 90,
        pano: pano.trim() || undefined,
      });

      onSavedLocation(saved);
      setFeedback({
        type: 'success',
        text:
          status === 'approved'
            ? `Lokace „${saved.name}“ byla schválena a uložena do Firestore.`
            : `Lokace „${saved.name}“ byla uložena jako rozpracovaný návrh.`,
      });

      if (editingLocation) {
        onCancelEdit();
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? `Uložení selhalo: ${error.message}`
            : 'Nepodařilo se uložit lokaci do Firestore.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* HORNÍ ŘADA (FULL-WIDTH 50 % / 50 %): Vlevo velké Street View, vpravo velká 2D mapa Mapy.com s vyhledáváním */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* VLEVO: 360° Google Street View */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl flex flex-col select-none">
          <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-950/85 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-2 text-xs text-slate-300 font-mono flex-wrap">
              <Compass className="w-4 h-4 text-emerald-400" />
              <span>
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </span>
              <span className="text-slate-500">• {heading}°</span>
              {pano.trim() && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-2 py-0.5 text-[10px]">
                  <Lock className="w-3 h-3" />
                  Snímek zamčen
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setViewResetCount((prev) => prev + 1)}
                title="Vrátit Street View zpět na výchozí pozici špendlíku"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                Zpět na start
              </button>

              <a
                href={googleMapsExternalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
              >
                Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="relative flex-1 min-h-[380px] lg:h-[58vh] lg:min-h-[480px] w-full bg-slate-950">
            {isDiscoveringRoad && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-slate-950/85 backdrop-blur-sm text-slate-200 px-4 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
                <p className="text-xs font-semibold">{discoveryStatus}</p>
              </div>
            )}
            <iframe
              key={`${coords.lat},${coords.lng},${heading},${pitch},${pano},${viewResetCount}`}
              title="Náhled Street View pro kurátora"
              src={streetViewUrl}
              className="w-full h-full border-0 block"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>

          {/* Telemetrická lišta: výška + vzdálenost k nejbližší obci */}
          <div className="px-4 py-2 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2 flex-wrap text-xs shrink-0 min-h-[38px]">
            {elevationInfo?.centerElevationM !== null || settlementInfo?.nearestSettlementName ? (
              <>
                <div className="flex items-center gap-3 flex-wrap text-slate-400 font-mono">
                  {elevationInfo && elevationInfo.centerElevationM !== null && (
                    <span>
                      Výška:{' '}
                      <strong className="text-slate-200">{elevationInfo.centerElevationM} m</strong>
                      {elevationInfo.maxNearbyElevationM !== null && (
                        <>
                          {' '}
                          (max {prefs.mountainRadiusKm} km:{' '}
                          <strong
                            className={
                              elevationInfo.isMountainArea ? 'text-emerald-300' : 'text-slate-200'
                            }
                          >
                            {elevationInfo.maxNearbyElevationM} m
                          </strong>
                          )
                        </>
                      )}
                    </span>
                  )}

                  {settlementInfo?.nearestSettlementName && (
                    <span>
                      Obec:{' '}
                      <strong className="text-slate-200">
                        {settlementInfo.nearestSettlementName}
                      </strong>{' '}
                      {settlementInfo.isInsideSettlement ? (
                        <span className="text-sky-300">(v zástavbě)</span>
                      ) : settlementInfo.distanceToEdgeKm !== null ? (
                        <span
                          className={
                            settlementInfo.isInhabited ? 'text-sky-300' : 'text-slate-400'
                          }
                        >
                          (~{settlementInfo.distanceToEdgeKm.toLocaleString('cs-CZ')} km od kraje)
                        </span>
                      ) : null}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {elevationInfo?.isMountainArea && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-2 py-0.5 text-[10px] font-semibold">
                      <Mountain className="w-3 h-3" />
                      Hory
                    </span>
                  )}
                  {settlementInfo && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        settlementInfo.isInhabited
                          ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                          : 'bg-slate-800/80 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Home className="w-3 h-3" />
                      {settlementInfo.isInhabited ? 'Obydlené' : 'Odlehlé'}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className="text-slate-500">
                Tip: Pokud se otáčení kamery po vyjetí myší zasekne, uvolníš ho pravým klikem nebo klávesou Esc.
              </span>
            )}
          </div>
        </div>

        {/* VPRAVO: Velká interaktivní 2D mapa Mapy.com s vyhledáváním míst v ČR */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl flex flex-col">
          {/* Hlavička mapy: vyhledávání míst + tlačítko Generovat silnici */}
          <div className="relative z-[1100] px-3.5 py-2 border-b border-slate-800 bg-slate-950 flex items-center gap-2 flex-wrap shrink-0">
            <div ref={searchBoxRef} className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={mapSearchQuery}
                onFocus={() => {
                  if (mapSearchResults.length > 0) setIsSearchDropdownOpen(true);
                }}
                onChange={(e) => setMapSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && mapSearchResults.length > 0) {
                    e.preventDefault();
                    handleSelectSearchResult(mapSearchResults[0]);
                  }
                }}
                placeholder="Hledat místo na mapě (např. Medvědín, Pardubice…)"
                className="w-full rounded-lg border border-slate-700/80 bg-slate-900 pl-8 pr-8 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
              {isSearchingMap ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              ) : (
                mapSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setMapSearchQuery('');
                      setMapSearchResults([]);
                      setIsSearchDropdownOpen(false);
                    }}
                    title="Vymazat hledání"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )
              )}

              {/* Našeptávač výsledků vyhledávání */}
              {isSearchDropdownOpen && mapSearchResults.length > 0 && (
                <ul className="absolute left-0 right-0 top-full mt-1 z-[1200] rounded-xl border border-slate-700 bg-slate-950 shadow-2xl overflow-hidden divide-y divide-slate-800 max-h-64 overflow-y-auto">
                  {mapSearchResults.map((place) => (
                    <li key={place.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectSearchResult(place)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-800/80 transition-colors cursor-pointer flex items-start gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{place.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">{place.subtitle}</p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              disabled={isDiscoveringRoad}
              onClick={() => void handlePickRandomRoad()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-md shadow-sky-500/20 transition-colors cursor-pointer shrink-0"
            >
              {isDiscoveringRoad ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Dice5 className="w-3.5 h-3.5" />
              )}
              Generovat silnici
            </button>
          </div>

          <div className="relative flex-1 min-h-[380px] lg:h-[58vh] lg:min-h-[480px] w-full guess-map-container">
            <MapContainer
              center={[coords.lat, coords.lng]}
              zoom={12}
              minZoom={regionConfig.minZoom}
              maxZoom={regionConfig.maxZoom}
              className="w-full h-full"
            >
              <MapyTileLayer apiKey={mapyApiKey} />
              <MapClickPicker onPick={handleMapClick} />
              <MapViewportController coords={coords} flyTarget={mapFlyTarget} />
              <Marker position={[coords.lat, coords.lng]} icon={targetMarkerIcon} />
            </MapContainer>
            <MapyLogoBadge />
          </div>

          <div className="px-4 py-2 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2 text-xs text-slate-400 shrink-0 min-h-[38px]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Vyhledávání přesune pohled mapy – kliknutím do mapy umístíš špendlík na silnici
            </span>
          </div>
        </div>
      </div>

      {/* SPODNÍ ŘADA (FULL-WIDTH POD MAPAMI): Vlevo nástroje generování/importu, vpravo formulář metadat a uložení */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* SPODNÍ LEVÝ PANEL (4 sloupce): Kritéria generátoru, Prahy a Import GPS/URL */}
        <div className="lg:col-span-4 space-y-4">
          {!editingLocation && (
            <div className="rounded-2xl border border-sky-500/25 bg-slate-900/95 p-4 shadow-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-sky-300 inline-flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" />
                  Kritéria generátoru
                </span>

                <div className="flex items-center gap-2">
                  {hasCustomGeneratorCriteria && (
                    <button
                      type="button"
                      onClick={resetGeneratorCriteria}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-sky-300 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Výchozí
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowThresholdsPanel((prev) => !prev)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      showThresholdsPanel
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Prahy
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Cílový kraj generátoru"
                  value={prefs.generatorRegionName ?? ''}
                  onChange={(e) => handleGeneratorRegionChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="">Kraj: Náhodný (celá ČR)</option>
                  {CZECH_REGIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Cílový okres generátoru"
                  value={prefs.generatorDistrictName ?? ''}
                  onChange={(e) => handleGeneratorDistrictChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="">Okres: Náhodný</option>
                  {generatorDistrictOptions.map((district) => (
                    <option key={district} value={district}>
                      okres {district}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Cílové prostředí generátoru"
                  value={prefs.generatorEnvironment ?? ''}
                  onChange={(e) =>
                    setPrefs((prev) => ({
                      ...prev,
                      generatorEnvironment: e.target.value
                        ? (e.target.value as LocationEnvironment)
                        : null,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="">Prostředí: Jakékoliv</option>
                  <option value="city">Jen Města</option>
                  <option value="village">Jen Vesnice</option>
                  <option value="mountains">Jen Hory</option>
                  <option value="countryside">Jen Venkov</option>
                </select>

                <select
                  aria-label="Obydlenost generátoru"
                  value={prefs.generatorInhabitedMode}
                  onChange={(e) =>
                    setPrefs((prev) => ({
                      ...prev,
                      generatorInhabitedMode: e.target.value as InhabitedGeneratorMode,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="inhabited">
                    Jen obydlené (≤ {prefs.maxSettlementDistanceKm} km)
                  </option>
                  <option value="any">Obydlenost: Jakákoliv</option>
                  <option value="remote">Jen odlehlá místa</option>
                </select>
              </div>

              {/* Nastavení prahů (vzdálenost k obci, okruh a výška hor) */}
              {showThresholdsPanel && (
                <div className="rounded-xl border border-emerald-500/25 bg-slate-950/90 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-emerald-300">
                      Prahy automatické detekce
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={prefs.autoFillMetadata}
                        onChange={(e) =>
                          setPrefs((prev) => ({ ...prev, autoFillMetadata: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer"
                      />
                      Auto-vyplňovat
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Obec max (km)</label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.2}
                        value={prefs.maxSettlementDistanceKm}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(10, Number(e.target.value) || 0));
                          setPrefs((prev) => ({ ...prev, maxSettlementDistanceKm: val }));
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Hory okruh (km)</label>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        step={1}
                        value={prefs.mountainRadiusKm}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(25, Number(e.target.value) || 0));
                          setPrefs((prev) => ({ ...prev, mountainRadiusKm: val }));
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Hory výška (m)</label>
                      <input
                        type="number"
                        min={200}
                        max={1600}
                        step={50}
                        value={prefs.mountainMinElevationMeters}
                        onChange={(e) => {
                          const val = Math.max(200, Math.min(1600, Number(e.target.value) || 750));
                          setPrefs((prev) => ({ ...prev, mountainMinElevationMeters: val }));
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Rychlý import Google Street View URL nebo GPS */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 shadow-xl space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-emerald-400" />
              Vložit GPS nebo URL ze Street View
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleParseUrl();
                  }
                }}
                placeholder="49.50446, 14.18418 nebo odkaz z Google Maps"
                className="flex-1 min-w-0 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleParseUrl}
                disabled={!urlInput.trim()}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                Načíst
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Pokud ve Street View dojedeš na lepší místo, otevři odkaz v Google Maps a vlož jeho URL
              sem – přenese se pozice, směr kamery i Pano ID.
            </p>
          </div>
        </div>

        {/* SPODNÍ PRAVÝ PANEL (8 sloupců): Metadata lokace, tagy, pokročilé a uložení */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/95 p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-bold text-white">
                {editingLocation ? 'Úprava existující lokace' : 'Metadata nové lokace'}
              </h2>
              {editingLocation && (
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Zrušit úpravu
                </button>
              )}
              {isGeocoding && (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzuji kraj, obec a výšku…
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={isGeocoding}
              onClick={() => void runMetadataAutofill(coords)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-emerald-300 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Přepočítat z GPS
            </button>
          </div>

          {/* 2-sloupcový formulář základních metadat */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Název lokace (zobrazí se hráči po vyhodnocení kola) *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="např. Špindlerův Mlýn – silnice pod Medvědínem"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Kraj</label>
              <select
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 focus:border-emerald-400 focus:outline-none"
              >
                {CZECH_REGIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Okres</label>
              <input
                type="text"
                value={districtName}
                onChange={(e) => setDistrictName(e.target.value)}
                placeholder="např. Pardubice"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Prostředí</label>
              <div className="grid grid-cols-4 gap-1.5">
                {ENVIRONMENT_ITEMS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setEnvironment(item.value)}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      environment === item.value
                        ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Počáteční obtížnost
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {DIFFICULTY_ITEMS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setDifficulty(item.value)}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      difficulty === item.value
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isInhabited}
                  onChange={(e) => setIsInhabited(e.target.checked)}
                  className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
                />
                Obydlené okolí (obec do {prefs.maxSettlementDistanceKm} km)
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>Směr kamery (heading)</span>
                <span className="font-mono text-slate-200">{heading}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={heading}
                onChange={(e) => setHeading(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Číselník tagů bez duplicit */}
          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-400" />
                Tagy z číselníku
              </span>
              <span className="text-[11px] text-slate-500">Vybráno: {selectedTags.length}</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {availableTags.map((tag) => {
                const isSelected = selectedTags.includes(tag.slug);
                return (
                  <button
                    key={tag.slug}
                    type="button"
                    onClick={() => toggleTag(tag.slug)}
                    title={`slug: ${tag.slug}`}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-800/80 space-y-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTagLabel}
                  onChange={(e) => setNewTagLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateTag();
                    }
                  }}
                  placeholder="Přidat nový tag (např. Rozhledna)"
                  className="flex-1 min-w-0 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateTag()}
                  disabled={!previewNewTagSlug || Boolean(duplicateTag) || isCreatingTag}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:cursor-not-allowed"
                >
                  {isCreatingTag ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  Přidat
                </button>
              </div>
              {newTagLabel.trim() && (
                <p className="text-[11px] font-mono">
                  {duplicateTag ? (
                    <span className="text-amber-400">
                      Duplicita: slug „{previewNewTagSlug}“ už existuje jako „{duplicateTag.label}“
                    </span>
                  ) : (
                    <span className="text-slate-500">Normalizovaný slug: {previewNewTagSlug}</span>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Sbalitelná sekce Pokročilé (Pano ID & náklon kamery) */}
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedCamera((prev) => !prev)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Pokročilé (Google Pano ID / náklon kamery)
                {pano.trim() && (
                  <span className="text-[10px] font-mono text-emerald-400">• aktivní</span>
                )}
              </span>
              {showAdvancedCamera ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showAdvancedCamera && (
              <div className="px-3.5 pb-3.5 pt-1.5 grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-slate-800/70">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Google Pano ID (na běžných silnicích nech prázdné)
                  </label>
                  <input
                    type="text"
                    value={pano}
                    onChange={(e) => setPano(e.target.value)}
                    placeholder="Vyplní se samo při vložení Street View URL"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-300 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Vertikální náklon kamery (pitch)</span>
                    <span className="font-mono text-slate-300">{pitch}°</span>
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={30}
                    value={pitch}
                    onChange={(e) => setPitch(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Zpětná vazba + Tlačítka uložení */}
          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : feedback.type === 'warning'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave('pending')}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-semibold text-sm px-5 py-3 transition-colors cursor-pointer"
            >
              <Clock className="w-4 h-4 text-amber-400" />
              Uložit jako návrh
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave('approved')}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm px-6 py-3 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Schválit a uložit do hry
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
