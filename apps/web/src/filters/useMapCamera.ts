import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { type FlyTarget, type Selection, ZOOM } from '@/components/map/types';
import { useAreas } from '@/hooks/queries';

const selKey = (cityCode: null | number, neighborhoodId: null | number) => `${cityCode}:${neighborhoodId}`;

/** Where the map should move: a point to fly to, or a district to fit. */
export function useMapCamera(cityCode: null | number, neighborhoodId: null | number) {
  const areas = useAreas();
  const [fit, setFit] = useState<null | { id: number; key: number }>(null);
  const [fly, setFly] = useState<FlyTarget | null>(null);
  const flown = useRef<null | string>(null); // selection a map click or check result already moved to
  const lastCity = useRef(cityCode);

  const centers = useMemo(() => {
    const map = new Map<string, [number, number]>();
    for (const f of areas.data?.features ?? []) {
      map.set(`${f.properties.type}:${f.properties.id}`, f.properties.center);
    }
    return map;
  }, [areas.data]);

  // A city or neighborhood chosen by list or text also moves the map; clearing a neighborhood does not.
  useEffect(() => {
    if (!areas.data) return; // runs again when it arrives, so an early pick is not lost
    const cityChanged = cityCode !== lastCity.current;
    lastCity.current = cityCode;
    if (selKey(cityCode, neighborhoodId) === flown.current) return;
    flown.current = null;
    const type = neighborhoodId != null ? 'neighborhood' : 'locality';
    const id = neighborhoodId ?? (cityChanged ? cityCode : null);
    if (id == null) return;
    const center = centers.get(`${type}:${id}`);
    const zoom = type === 'neighborhood' ? ZOOM.neighborhood : ZOOM.city;
    if (center) setFly({ key: Date.now(), lat: center[1], lon: center[0], zoom });
  }, [cityCode, neighborhoodId, areas.data, centers]);

  const flyTo = useCallback((target: FlyTarget, sel: Selection) => {
    flown.current = selKey(sel.cityCode, sel.neighborhoodId);
    setFly(target);
  }, []);

  const fitDistrict = useCallback((id: number, inCity?: number) => {
    if (inCity != null) flown.current = selKey(inCity, null); // the district move wins over the city move
    setFit({ id, key: Date.now() });
  }, []);

  return { fit, fitDistrict, fly, flyTo };
}
