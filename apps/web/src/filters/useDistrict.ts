import type { MetaResponse } from '@madlan/shared';

import { useEffect, useState } from 'react';

type City = MetaResponse['cities'][number];

/** District only narrows the list, so it is not form data; a chosen neighborhood (e.g. map click) decides it. */
export function useDistrict(city: City | undefined, cityCode: null | number, neighborhoodQuarter: null | number) {
  const [picked, setPicked] = useState<null | number>(null);
  const quarterId = neighborhoodQuarter ?? (city?.quarters.some((q) => q.id === picked) ? picked : null);

  useEffect(() => {
    if (neighborhoodQuarter != null) setPicked(neighborhoodQuarter); // stays after the neighborhood is cleared
  }, [neighborhoodQuarter]);
  useEffect(() => {
    if (picked != null && Math.floor(picked / 100) !== cityCode) setPicked(null); // id = cityCode * 100 + number
  }, [cityCode]); // biome-ignore lint/correctness/useExhaustiveDependencies: intentional narrow deps

  return [quarterId, setPicked] as const;
}
