import type { AreaFeatureProps } from '@madlan/shared';

import { useMemo } from 'react';

import { useAreas } from '@/hooks/queries';

import { quantileBreaks } from './colorScale';

/** Features and color breaks for the active map layer. */
export function useAreaLayer(layer: AreaFeatureProps['type']) {
  const areas = useAreas();
  const features = useMemo(
    () => (areas.data?.features ?? []).filter((f) => f.properties.type === layer),
    [areas.data, layer],
  );
  const breaks = useMemo(
    () => quantileBreaks(features.map((f) => f.properties.baseline).filter((v): v is number => v != null)),
    [features],
  );
  return { breaks, features, isError: areas.isError };
}
