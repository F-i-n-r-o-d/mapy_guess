import type { LocationTag } from '../types/game';

/**
 * Sjednotí libovolný text tagu do kanonického slugu,
 * aby v databázi nikdy nevznikaly duplicity typu `hlavni-tah` vs. `hlavni_tah` vs. `Hlavní tah`.
 */
export function normalizeTagSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Výchozí číselník tagů pro kolekci `tags` ve Firestore (připraveno i pro budoucí kurátorský mód).
 */
export const DEFAULT_LOCATION_TAGS: LocationTag[] = [
  { slug: 'silnice', label: 'Silnice' },
  { slug: 'hlavni-tah', label: 'Hlavní tah' },
  { slug: 'dalnice', label: 'Dálnice' },
  { slug: 'most', label: 'Most' },
  { slug: 'krizovatka', label: 'Křižovatka' },
  { slug: 'prehrada', label: 'Přehrada' },
  { slug: 'reka', label: 'Řeka' },
  { slug: 'les', label: 'Les' },
  { slug: 'horske-sedlo', label: 'Horské sedlo' },
];
