import { TileLayer } from 'react-leaflet';

export type MapyMapset = 'outdoor' | 'basic' | 'winter' | 'aerial';

interface MapyTileLayerProps {
  apiKey: string;
  /** Výchozí vrstva: turistická mapa (`outdoor` – vrstevnice, stínování, turistické trasy). */
  mapset?: MapyMapset;
}

/**
 * Znovupoužitelná vrstva rastrových dlaždic z Mapy.com REST API
 * včetně povinné atribuce dle licenčních podmínek Mapy.com.
 */
export function MapyTileLayer({ apiKey, mapset = 'outdoor' }: MapyTileLayerProps) {
  const tileUrl = `https://api.mapy.com/v1/maptiles/${mapset}/256/{z}/{x}/{y}?apikey=${encodeURIComponent(apiKey)}`;

  return (
    <TileLayer
      url={tileUrl}
      tileSize={256}
      minZoom={0}
      maxZoom={19}
      attribution='&copy; <a href="https://api.mapy.com/copyright" target="_blank" rel="noreferrer">Seznam.cz a.s. a další</a>'
    />
  );
}

/**
 * Povinné klikatelné logo Mapy.com umístěné v levém dolním rohu mapového okna.
 */
export function MapyLogoBadge() {
  return (
    <a
      href="https://mapy.com/"
      target="_blank"
      rel="noreferrer"
      aria-label="Mapy.com"
      className="absolute bottom-1.5 left-1.5 z-[400] inline-flex items-center rounded bg-white/90 px-1.5 py-0.5 shadow-sm hover:bg-white transition-colors"
    >
      <img
        src="https://api.mapy.com/img/api/logo.svg"
        alt="Mapy.com"
        className="h-4 w-auto block"
      />
    </a>
  );
}
