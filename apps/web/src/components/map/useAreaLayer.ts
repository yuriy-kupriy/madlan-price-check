import type { AreaFeatureProps } from '@madlan/shared';

import { useMemo } from 'react';

import { useAreas } from '@/hooks/queries';

import { quantileBreaks } from './colorScale';
import { NEIGHBORHOOD_ZOOM } from './types';

/** What the map draws at this zoom: cities below NEIGHBORHOOD_ZOOM, neighborhoods from it up. */
export function useAreaLayer(zoom: number) {
  const areas = useAreas();
  const layer: AreaFeatureProps['type'] = zoom >= NEIGHBORHOOD_ZOOM ? 'neighborhood' : 'locality';
  const features = useMemo(
    () => (areas.data?.features ?? []).filter((f) => f.properties.type === layer),
    [areas.data, layer],
  );
  const breaks = useMemo(
    () => quantileBreaks(features.map((f) => f.properties.baseline).filter((v): v is number => v != null)),
    [features],
  );
  return { breaks, features, isError: areas.isError, layer };
}
