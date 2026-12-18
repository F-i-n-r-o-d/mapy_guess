import { useEffect, useState } from 'react';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import { Check, Maximize2, Minimize2, Pin, PinOff } from 'lucide-react';
import type { LatLng, RegionConfig } from '../types/game';
import { guessMarkerIcon } from '../utils/mapIcons';
import { MapyLogoBadge, MapyTileLayer } from './MapyTileLayer';

interface GuessMapProps {
  apiKey: string;
  region: RegionConfig;
  roundKey: string;
  guess: LatLng | null;
  onPlaceGuess: (coords: LatLng) => void;
  onSubmitGuess: () => void;
}

function MapClickHandler({ onPlaceGuess }: { onPlaceGuess: (coords: LatLng) => void }) {
  useMapEvents({
    click(event) {
      onPlaceGuess({
        lat: event.latlng.lat,
        lng: event.latlng.lng,
      });
    },
  });

  return null;
}

/**
 * Hlídá změnu velikosti mapového kontejneru (při plynulém zvětšení na hover/klik),
 * aby Leaflet průběžně dokreslil všechny dlaždice bez šedých pruhů.
 */
function MapResizeHandler() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  return null;
}

/**
 * Při přechodu na nové kolo vycentruje mapu zpět na výchozí pohled regionu.
 */
function MapResetView({ roundKey, region }: { roundKey: string; region: RegionConfig }) {
  const map = useMap();

  useEffect(() => {
    map.setView([region.center.lat, region.center.lng], region.defaultZoom, { animate: false });
  }, [map, roundKey, region.center.lat, region.center.lng, region.defaultZoom]);

  return null;
}

export function GuessMap({
  apiKey,
  region,
  roundKey,
  guess,
  onPlaceGuess,
  onSubmitGuess,
}: GuessMapProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isPinnedExpanded, setIsPinnedExpanded] = useState(false);

  const isExpanded = isHovered || isPinnedExpanded;

  // Klávesová zkratka Mezerník pro rychlé potvrzení tipu
  useEffect(() => {
    if (!guess) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT')) return;
      event.preventDefault();
      onSubmitGuess();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [guess, onSubmitGuess]);

  return (
    <aside
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`fixed bottom-4 right-4 z-30 flex flex-col rounded-2xl border border-slate-700/90 bg-slate-950/95 shadow-2xl overflow-hidden transition-[width,height] duration-300 ease-out ${
        isExpanded
          ? 'w-[min(92vw,560px)] h-[min(64vh,430px)]'
          : 'w-[270px] sm:w-[310px] h-[220px] sm:h-[245px]'
      }`}
    >
      {/* Horní lišta plovoucí mapy */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-900/95 border-b border-slate-800 shrink-0 select-none">
        <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${guess ? 'bg-sky-400' : 'bg-slate-500'}`}
            aria-hidden="true"
          />
          {guess ? 'Tip umístěn – můžeš ho upravit kliknutím' : 'Klikni do mapy a označ místo'}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIsPinnedExpanded((prev) => !prev)}
            title={isPinnedExpanded ? 'Odepnout a zmenšit mapu' : 'Připnout zvětšenou mapu'}
            className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
              isPinnedExpanded
                ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            {isPinnedExpanded ? (
              <PinOff className="w-3.5 h-3.5" />
            ) : isExpanded ? (
              <Pin className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {isPinnedExpanded && (
            <button
              type="button"
              onClick={() => {
                setIsPinnedExpanded(false);
                setIsHovered(false);
              }}
              title="Zmenšit mapu"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Samotná interaktivní Leaflet mapa s podklady Mapy.com */}
      <div className="relative flex-1 min-h-0 w-full guess-map-container">
        <MapContainer
          center={[region.center.lat, region.center.lng]}
          zoom={region.defaultZoom}
          minZoom={region.minZoom}
          maxZoom={region.maxZoom}
          zoomControl={true}
          className="w-full h-full"
        >
          <MapyTileLayer apiKey={apiKey} />
          <MapClickHandler onPlaceGuess={onPlaceGuess} />
          <MapResizeHandler />
          <MapResetView roundKey={roundKey} region={region} />
          {guess && <Marker position={[guess.lat, guess.lng]} icon={guessMarkerIcon} />}
        </MapContainer>
        <MapyLogoBadge />
      </div>

      {/* Spodní tlačítko Hádat */}
      <div className="p-2.5 bg-slate-900/95 border-t border-slate-800 shrink-0">
        <button
          type="button"
          disabled={!guess}
          onClick={onSubmitGuess}
          className={`w-full py-2.5 px-4 rounded-xl font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-all ${
            guess
              ? 'bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 shadow-lg shadow-emerald-500/20 cursor-pointer'
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
          {guess ? 'Hádat' : 'Nejprve vyber bod na mapě'}
          {guess && (
            <span className="hidden sm:inline-block ml-1 text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-950/20 text-slate-950/80">
              Mezerník
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}
