import { useEffect, useState } from 'react';
import { DEFAULT_REGION_CODE } from '../config/regions';
import {
  fetchApprovedLocations,
  fetchPublicTags,
  type LocationsDataSource,
} from '../services/locationsRepository';
import type { GameLocation, LocationTag, RegionCode } from '../types/game';

interface UseLocationsState {
  locations: GameLocation[];
  tags: LocationTag[];
  source: LocationsDataSource;
  notice?: string;
  isLoading: boolean;
}

export function useLocations(regionCode: RegionCode = DEFAULT_REGION_CODE): UseLocationsState {
  const [state, setState] = useState<UseLocationsState>({
    locations: [],
    tags: [],
    source: 'local-fallback',
    isLoading: true,
  });

  useEffect(() => {
    let isCancelled = false;

    setState((prev) => ({ ...prev, isLoading: true }));

    Promise.all([fetchApprovedLocations(regionCode), fetchPublicTags()]).then(
      ([locResult, loadedTags]) => {
        if (isCancelled) return;

        // Sloučí číselník tagů s případnými dalšími tagy použitými na načtených lokacích
        const tagMap = new Map<string, LocationTag>();
        for (const tag of loadedTags) {
          tagMap.set(tag.slug, tag);
        }
        for (const loc of locResult.locations) {
          for (const slug of loc.tags) {
            if (!tagMap.has(slug)) {
              tagMap.set(slug, { slug, label: slug });
            }
          }
        }

        const mergedTags = Array.from(tagMap.values()).sort((a, b) =>
          a.label.localeCompare(b.label, 'cs'),
        );

        setState({
          locations: locResult.locations,
          tags: mergedTags,
          source: locResult.source,
          notice: locResult.notice,
          isLoading: false,
        });
      },
    );

    return () => {
      isCancelled = true;
    };
  }, [regionCode]);

  return state;
}
