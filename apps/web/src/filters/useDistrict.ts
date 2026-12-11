import type { MetaResponse } from '@madlan/shared';

import { useCallback, useEffect, useState } from 'react';

type City = MetaResponse['cities'][number];

/** District only narrows the list, so it is not form data; a chosen neighborhood (e.g. map click) decides it. */
export function useDistrict(city: City | undefined, cityCode: null | number, neighborhoodQuarter: null | number) {
  const [picked, setPicked] = useState<null | { cityCode: number; id: number }>(null);
  const validPicked =
    picked?.cityCode === cityCode && city?.quarters.some((q) => q.id === picked.id) ? picked.id : null;
  const quarterId = neighborhoodQuarter ?? validPicked;

  useEffect(() => {
    if (neighborhoodQuarter != null && cityCode != null) setPicked({ cityCode, id: neighborhoodQuarter }); // stays after the neighborhood is cleared
  }, [neighborhoodQuarter, cityCode]);
  useEffect(() => {
    setPicked((p) => (p && p.cityCode !== cityCode ? null : p));
  }, [cityCode]);

  const setDistrict = useCallback(
    (id: null | number, inCity?: number) => {
      const targetCity = inCity ?? cityCode;
      setPicked(id != null && targetCity != null ? { cityCode: targetCity, id } : null);
    },
    [cityCode],
  );

  return [quarterId, setDistrict] as const;
}
