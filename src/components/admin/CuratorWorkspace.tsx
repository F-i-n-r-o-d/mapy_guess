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
  Link2,
  Loader2,
  Lock,
  MapPin,
  Mountain,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { DEFAULT_REGION_CODE, getRegionConfig } from '../../config/regions';
import { createTagAdmin, saveLocationAdmin } from '../../services/adminRepository';
import {
  DEFAULT_MOUNTAIN_SETTINGS,
  reverseGeocodeCzech,
  type ElevationAnalysis,
  type MountainDetectionSettings,
  type RoadHint,
} from '../../services/geocoding';
import { discoverRandomCzechRoadPoint } from '../../services/roadDiscovery';
import type {
  GameLocation,
  LatLng,
  LocationDifficulty,
  LocationEnvironment,
  LocationStatus,
  LocationTag,
} from '../../types/game';
import { CZECH_REGIONS } from '../../utils/czechRandom';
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
}

const PREFS_STORAGE_KEY = 'mapyguess_curator_prefs_v1';

const DEFAULT_PREFS: CuratorPreferences = {
  autoFillMetadata: true,
  mountainRadiusKm: DEFAULT_MOUNTAIN_SETTINGS.radiusKm,
  mountainMinElevationMeters: DEFAULT_MOUNTAIN_SETTINGS.minElevationMeters,
};

function loadCuratorPrefs(): CuratorPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<CuratorPreferences>;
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

function MapCenterSync({ coords }: { coords: LatLng }) {
  const map = useMap();

  useEffect(() => {
    map.panTo([coords.lat, coords.lng], { animate: true });
  }, [map, coords.lat, coords.lng]);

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
  const [showPrefsPanel, setShowPrefsPanel] = useState(false);
  const [showAdvancedCamera, setShowAdvancedCamera] = useState(false);

  const [coords, setCoords] = useState<LatLng>(regionConfig.center);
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

  const [urlInput, setUrlInput] = useState('');
  const [newTagLabel, setNewTagLabel] = useState('');
  const [isDiscoveringRoad, setIsDiscoveringRoad] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Chrání před souběhem (pokud kurátor klikne 3× rychle po sobě, zapíše se jen poslední dotaz)
  const geocodeReqIdRef = useRef(0);
  const hasAutoInitializedRef = useRef(false);

  // Ukládá nastavení detekce hor do localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignoruj chyby storage v privátním režimu
    }
  }, [prefs]);

  const availableTagSlugs = useMemo(
    () => new Set(availableTags.map((t) => t.slug)),
    [availableTags],
  );

  const runMetadataAutofill = useCallback(
    async (
      targetCoords: LatLng,
      roadHint?: RoadHint,
      overrideSettings?: MountainDetectionSettings,
    ) => {
      const reqId = ++geocodeReqIdRef.current;
      setIsGeocoding(true);

      const mountainSettings: MountainDetectionSettings = overrideSettings ?? {
        radiusKm: prefs.mountainRadiusKm,
        minElevationMeters: prefs.mountainMinElevationMeters,
      };

      try {
        const suggestion = await reverseGeocodeCzech(targetCoords, mountainSettings, roadHint);
        if (geocodeReqIdRef.current !== reqId) return;

        setName(suggestion.name);
        if (suggestion.regionName) setRegionName(suggestion.regionName);
        setDistrictName(suggestion.districtName);
        setEnvironment(suggestion.environment);
        setIsInhabited(suggestion.isInhabited);
        setElevationInfo(suggestion.elevation);

        // Vybere jen tagy, které existují v číselníku
        const validTags = suggestion.suggestedTags.filter((slug) => availableTagSlugs.has(slug));
        if (validTags.length > 0) {
          setSelectedTags(validTags);
        }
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
    [prefs.mountainRadiusKm, prefs.mountainMinElevationMeters, availableTagSlugs],
  );

  const handlePickRandomRoad = useCallback(async () => {
    if (editingLocation) onCancelEdit();
    setIsDiscoveringRoad(true);
    setFeedback(null);
    setElevationInfo(null);

    try {
      const discovered = await discoverRandomCzechRoadPoint();
      setCoords(discovered.coords);
      setHeading(discovered.heading);
      setPitch(0);
      setPano('');
      setName('');
      setDistrictName('');

      if (!discovered.snappedToRoad) {
        setFeedback({
          type: 'error',
          text: 'Nepodařilo se přichytit bod na silnici (OSRM dočasně nedostupné) – zobrazen náhodný bod. Zkus kliknout znovu nebo vyber silnici na mapě.',
        });
      }

      if (prefs.autoFillMetadata) {
        await runMetadataAutofill(discovered.coords, discovered);
      }
    } finally {
      setIsDiscoveringRoad(false);
    }
  }, [editingLocation, onCancelEdit, prefs.autoFillMetadata, runMetadataAutofill]);

  // Při prvním otevření kurátora rovnou najde první reálnou českou silnici
  useEffect(() => {
    if (editingLocation || hasAutoInitializedRef.current) return;
    hasAutoInitializedRef.current = true;
    void handlePickRandomRoad();
  }, [editingLocation, handlePickRandomRoad]);

  // Naplní formulář při otevření existující lokace k editaci
  useEffect(() => {
    if (!editingLocation) return;

    geocodeReqIdRef.current += 1; // zruší případný běžící auto-fill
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

  const handleMapClick = (nextCoords: LatLng) => {
    setCoords(nextCoords);
    setPano('');
    setElevationInfo(null);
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
        text: 'Vyplň prosím název lokace (můžeš použít tlačítko pro předvyplnění z GPS).',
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEVÝ SLOUPEC: Živý Street View + interaktivní 2D mapa Mapy.com */}
      <div className="lg:col-span-7 space-y-4">
        {/* 360° Street View náhled */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
          <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2 flex-wrap">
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

            <a
              href={googleMapsExternalUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
            >
              Otevřít v Google Maps
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="relative h-[340px] sm:h-[420px] w-full bg-slate-950">
            {isDiscoveringRoad && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-slate-950/85 backdrop-blur-sm text-slate-200">
                <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
                <p className="text-xs font-semibold">
                  Hledám zpevněnou českou silnici v OpenStreetMap…
                </p>
              </div>
            )}
            <iframe
              key={`${coords.lat},${coords.lng},${heading},${pitch},${pano}`}
              title="Náhled Street View pro kurátora"
              src={streetViewUrl}
              className="w-full h-full border-0"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>

          {/* Informační lišta s naměřenou nadmořskou výškou */}
          {elevationInfo && elevationInfo.centerElevationM !== null && (
            <div className="px-4 py-2 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2 flex-wrap text-xs">
              <div className="flex items-center gap-3 text-slate-400 font-mono">
                <span>
                  Výška bodu:{' '}
                  <strong className="text-slate-200">{elevationInfo.centerElevationM} m n. m.</strong>
                </span>
                {elevationInfo.maxNearbyElevationM !== null && (
                  <span>
                    Max v okolí {prefs.mountainRadiusKm} km:{' '}
                    <strong
                      className={
                        elevationInfo.isMountainArea ? 'text-emerald-300' : 'text-slate-200'
                      }
                    >
                      {elevationInfo.maxNearbyElevationM} m n. m.
                    </strong>
                  </span>
                )}
              </div>

              {elevationInfo.isMountainArea && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-2.5 py-0.5 text-[11px] font-semibold">
                  <Mountain className="w-3 h-3" />
                  Detekovány Hory (≥ {prefs.mountainMinElevationMeters} m)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Interaktivní 2D mapa Mapy.com pro výběr / doladění polohy */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
          <div className="px-4 py-2 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              Kliknutím do mapy přesuneš špendlík na přesnou silnici (metadata se aktualizují sama)
            </span>
          </div>

          <div className="relative h-[250px] sm:h-[280px] w-full guess-map-container">
            <MapContainer
              center={[coords.lat, coords.lng]}
              zoom={12}
              minZoom={regionConfig.minZoom}
              maxZoom={regionConfig.maxZoom}
              className="w-full h-full"
            >
              <MapyTileLayer apiKey={mapyApiKey} />
              <MapClickPicker onPick={handleMapClick} />
              <MapCenterSync coords={coords} />
              <Marker position={[coords.lat, coords.lng]} icon={targetMarkerIcon} />
            </MapContainer>
            <MapyLogoBadge />
          </div>
        </div>
      </div>

      {/* PRAVÝ SLOUPEC: Generátor, import URL, nastavení hor, metadata a tagy */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/95 p-5 shadow-xl space-y-4">
        {/* Horní akční lišta */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-base font-bold text-white">
            {editingLocation ? 'Úprava lokace' : 'Nová kandidátní lokace'}
          </h2>

          <div className="flex items-center gap-1.5">
            {editingLocation && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Zrušit
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPrefsPanel((prev) => !prev)}
              title="Nastavení automatického předvyplňování a prahu pro Hory"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                showPrefsPanel
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Hory
            </button>

            <button
              type="button"
              disabled={isDiscoveringRoad}
              onClick={() => void handlePickRandomRoad()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 border border-sky-500/35 px-3 py-1.5 text-xs font-semibold text-sky-300 transition-colors cursor-pointer"
            >
              {isDiscoveringRoad ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Dice5 className="w-4 h-4" />
              )}
              Náhodná silnice v ČR
            </button>
          </div>
        </div>

        {/* Rozbalitelný panel: Nastavení auto-vyplňování a detekce hor */}
        {showPrefsPanel && (
          <div className="rounded-xl border border-emerald-500/25 bg-slate-950/90 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5">
                <Mountain className="w-3.5 h-3.5" />
                Nastavení předvyplňování a detekce hor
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Okruh hledání vrcholů (km)
                </label>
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
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Práh pro Hory (m n. m.)
                </label>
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
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Pokud v okruhu <strong className="text-slate-300">{prefs.mountainRadiusKm} km</strong>{' '}
              od bodu existuje místo s výškou alespoň{' '}
              <strong className="text-slate-300">{prefs.mountainMinElevationMeters} m n. m.</strong>,
              prostředí se automaticky předvyplní jako <strong className="text-slate-300">Hory</strong>.
            </p>
          </div>
        )}

        {/* Rychlý import Google Street View URL nebo GPS */}
        <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-emerald-400" />
            Vložit GPS („49.504, 14.184“) nebo URL ze Street View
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
              className="flex-1 min-w-0 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleParseUrl}
              disabled={!urlInput.trim()}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Načíst
            </button>
          </div>
        </div>

        {/* Stav automatického předvyplňování + ruční přepočet */}
        <div className="flex items-center justify-between gap-2 text-xs">
          {isGeocoding ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Analyzuji polohu, kraj a okolní kopce…
            </span>
          ) : (
            <span className="text-[11px] text-slate-500">
              Hory: ≥ {prefs.mountainMinElevationMeters} m v okruhu {prefs.mountainRadiusKm} km
            </span>
          )}

          <button
            type="button"
            disabled={isGeocoding}
            onClick={() => void runMetadataAutofill(coords)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Přepočítat z GPS
          </button>
        </div>

        {/* Formulář metadat */}
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Název lokace (zobrazí se po vyhodnocení kola) *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="např. Silnice II/101 – příjezd do Říčan"
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                placeholder="např. Písek"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Prostředí */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Prostředí</label>
            <div className="grid grid-cols-4 gap-1.5">
              {ENVIRONMENT_ITEMS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setEnvironment(item.value)}
                  className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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

          {/* Obtížnost */}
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
                  className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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

          {/* Obydlenost + natočení kamery */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-0.5">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isInhabited}
                onChange={(e) => setIsInhabited(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
              />
              Obydlené okolí (obec / intravilán)
            </label>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>Směr kamery</span>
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
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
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

            {/* Přidání nového tagu s kontrolou duplicitního slugu */}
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
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:cursor-not-allowed"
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
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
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
              <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-slate-800/70">
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Na běžných silnicích nech prázdné. Hodí se jen pro centra měst, kde chceš zamknout
                  konkrétní 360° fotku (vyplní se automaticky při vložení odkazu z Google Street View).
                </p>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Google Pano ID
                  </label>
                  <input
                    type="text"
                    value={pano}
                    onChange={(e) => setPano(e.target.value)}
                    placeholder="Ponech prázdné pro výchozí silniční Street View"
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
        </div>

        {/* Zpětná vazba */}
        {feedback && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Tlačítka uložení */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave('approved')}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm px-4 py-3 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            Schválit a uložit
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave('pending')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-semibold text-sm px-4 py-3 transition-colors cursor-pointer"
          >
            <Clock className="w-4 h-4 text-amber-400" />
            Uložit jako návrh
          </button>
        </div>
      </div>
    </div>
  );
}
