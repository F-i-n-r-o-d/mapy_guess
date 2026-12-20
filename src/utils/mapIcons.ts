import L from 'leaflet';

/**
 * Vlastní SVG špendlík pro tip uživatele (modrý/azurový).
 * Použití L.divIcon zároveň řeší známý problém s cestami k výchozím PNG ikonám Leafletu ve Vite buildu.
 */
export const guessMarkerIcon = L.divIcon({
  className: 'mapy-guess-marker',
  html: `
    <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 3px 6px rgba(2, 6, 23, 0.55));">
        <path d="M16 3C9.92487 3 5 7.92487 5 14C5 21.5 16 30 16 30C16 30 27 21.5 27 14C27 7.92487 22.0751 3 16 3Z" fill="#0ea5e9" stroke="#ffffff" stroke-width="2.5"/>
        <circle cx="16" cy="14" r="4.5" fill="#ffffff"/>
      </svg>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 30],
  tooltipAnchor: [0, -28],
});

/**
 * Vlastní SVG špendlík pro skutečnou polohu (smaragdový s kroužkem).
 */
export const targetMarkerIcon = L.divIcon({
  className: 'mapy-target-marker',
  html: `
    <div style="position: relative; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center;">
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 4px 8px rgba(2, 6, 23, 0.6));">
        <path d="M18 3C11.3726 3 6 8.37258 6 15C6 23.25 18 33 18 33C18 33 30 23.25 30 15C30 8.37258 24.6274 3 18 3Z" fill="#10b981" stroke="#ffffff" stroke-width="2.5"/>
        <path d="M14 15.2L16.8 18L22.5 12.3" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
  `,
  iconSize: [36, 36],
  iconAnchor: [18, 33],
  tooltipAnchor: [0, -32],
});

/**
 * Kompaktní barevný kruhový pin s iniciálami hráče pro multiplayerovou mapu výsledků (až 20 hráčů).
 */
export function createPlayerMarkerIcon(
  initials: string,
  color: string,
  options?: { isSelf?: boolean; isHighlighted?: boolean },
): L.DivIcon {
  const isHighlighted = Boolean(options?.isHighlighted);
  const isSelf = Boolean(options?.isSelf);
  const size = isHighlighted ? 34 : isSelf ? 30 : 26;
  const border = isHighlighted ? '3px solid #ffffff' : isSelf ? '2.5px solid #ffffff' : '2px solid rgba(255,255,255,0.9)';
  const shadow = isHighlighted
    ? `0 0 0 4px ${color}55, 0 4px 12px rgba(2,6,23,0.75)`
    : '0 3px 8px rgba(2,6,23,0.6)';

  const safeInitials = initials.replace(/[<>&"']/g, '').slice(0, 2);

  return L.divIcon({
    className: 'mapy-player-marker',
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 9999px;
        background: ${color};
        border: ${border};
        box-shadow: ${shadow};
        color: #020617;
        font-family: 'Inter', system-ui, sans-serif;
        font-size: ${isHighlighted ? 11 : 10}px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
        transition: transform 0.15s ease;
      ">${safeInitials}</div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    tooltipAnchor: [0, -(size / 2 + 2)],
  });
}
