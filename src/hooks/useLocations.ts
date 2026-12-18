import { useEffect, useState } from 'react';
import { DEFAULT_REGION_CODE } from '../config/regions';
import {
  fetchApprovedLocations,
  type LocationsDataSource,
} from '../services/locationsRepository';
import type { GameLocation, RegionCode } from '../types/game';

interface UseLocationsState {
  locations: GameLocation[];
  source: LocationsDataSource;
  notice?: string;
  isLoading: boolean;
}

export function useLocations(regionCode: RegionCode = DEFAULT_REGION_CODE): UseLocationsState {
  const [state, setState] = useState<UseLocationsState>({
    locations: [],
    source: 'local-fallback',
    isLoading: true,
  });

  useEffect(() => {
    let isCancelled = false;

    setState((prev) => ({ ...prev, isLoading: true }));

    fetchApprovedLocations(regionCode).then((result) => {
      if (isCancelled) return;
      setState({
        locations: result.locations,
        source: result.source,
        notice: result.notice,
        isLoading: false,
      });
    });

    return () => {
      isCancelled = true;
    };
  }, [regionCode]);

  return state;
}
