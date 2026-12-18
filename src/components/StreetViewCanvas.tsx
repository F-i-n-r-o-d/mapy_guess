import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { GameLocation } from '../types/game';

interface StreetViewCanvasProps {
  location: GameLocation;
  apiKey: string;
}

export function StreetViewCanvas({ location, apiKey }: StreetViewCanvasProps) {
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const isLoaded = loadedId === location.id;

  const params = new URLSearchParams({
    key: apiKey,
    location: `${location.lat},${location.lng}`,
    heading: String(location.heading ?? 0),
    pitch: String(location.pitch ?? 0),
    fov: String(location.fov ?? 90),
  });

  // Pokud má lokace zamčené konkrétní Google Panorama ID, Embed API otevře přesně toto panorama
  // a parametr `location` slouží jen jako záloha.
  if (location.pano) {
    params.set('pano', location.pano);
  }

  const embedUrl = `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;

  return (
    <div className="fixed inset-0 w-full h-full bg-slate-950 overflow-hidden">
      {/* Načítací vrstva při přechodu mezi lokacemi */}
      {!isLoaded && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950 text-slate-300 pointer-events-none">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
          <p className="text-sm font-medium tracking-wide">Načítám 360° výhled lokace…</p>
        </div>
      )}

      <iframe
        key={location.id}
        title="Google Street View – hádaná lokace"
        src={embedUrl}
        className="w-full h-full border-0"
        allowFullScreen
        loading="eager"
        referrerPolicy="no-referrer-when-downgrade"
        onLoad={() => setLoadedId(location.id)}
      />
    </div>
  );
}
