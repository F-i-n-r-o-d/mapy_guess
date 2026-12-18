export interface ParsedStreetViewInput {
  lat: number;
  lng: number;
  heading?: number;
  pitch?: number;
  pano?: string;
}

/**
 * Vyparsuje Google Maps Street View URL (nebo čisté souřadnice "lat, lng").
 * Podporuje např.:
 *  - https://www.google.com/maps/@49.50446,14.18418,3a,75y,95.2h,88.5t/data=!3m6!1e1!3m4!1sABC123xyz!2e0...
 *  - 49.50446, 14.18418
 */
export function parseStreetViewInput(rawInput: string): ParsedStreetViewInput | null {
  const text = rawInput.trim();
  if (!text) return null;

  // 1. Standardní Google Maps URL s `@lat,lng,...`
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,([^/?#]+))?/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

    const result: ParsedStreetViewInput = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    };

    // Směr kamery (`heading`) např. `95.2h`
    const headingMatch = text.match(/,(-?\d+(?:\.\d+)?)h/);
    if (headingMatch) {
      const h = Math.round(Number(headingMatch[1]));
      if (!Number.isNaN(h)) {
        result.heading = ((h % 360) + 360) % 360;
      }
    }

    // Náklon kamery (`pitch`) – v Google URL je `90t` = rovně (0° pitch)
    const tiltMatch = text.match(/,(\d+(?:\.\d+)?)t/);
    if (tiltMatch) {
      const t = Number(tiltMatch[1]);
      if (!Number.isNaN(t)) {
        result.pitch = Math.max(-45, Math.min(45, Math.round(t - 90)));
      }
    }

    // Přesné Google Panorama ID (`!1s<PANO_ID>!2e0` nebo `panoid=...`)
    const panoMatch =
      text.match(/!1s([A-Za-z0-9_-]{18,})!2e0/) ??
      text.match(/[?&]panoid=([A-Za-z0-9_-]{18,})/);
    if (panoMatch?.[1]) {
      result.pano = panoMatch[1];
    }

    return result;
  }

  // 2. Čistý pár souřadnic "49.50446, 14.18418"
  const coordsMatch = text.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (coordsMatch) {
    const lat = Number(coordsMatch[1]);
    const lng = Number(coordsMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
    }
  }

  return null;
}
