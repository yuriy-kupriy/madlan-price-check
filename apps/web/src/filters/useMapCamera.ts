import { useEffect, useRef, useState } from 'react';

import { type FlyTarget, type Selection, ZOOM } from '@/components/map/types';
import { useAreas } from '@/hooks/queries';

/** Where the map should move: a point to fly to, or a district to fit. */
export function useMapCamera(cityCode: null | number, neighborhoodId: null | number) {
  const areas = useAreas();
  const [fit, setFit] = useState<null | { id: number; key: number }>(null);
  const [fly, setFly] = useState<FlyTarget | null>(null);
  const flown = useRef<null | string>(null); // selection a map click or check result already moved to
  const lastCity = useRef(cityCode);

  // A city or neighborhood chosen by list or text also moves the map; clearing a neighborhood does not.
  useEffect(() => {
    if (!areas.data) return; // runs again when it arrives, so an early pick is not lost
    const cityChanged = cityCode !== lastCity.current;
    lastCity.current = cityCode;
    if (`${cityCode}:${neighborhoodId}` === flown.current) return;
    flown.current = null;
    const type = neighborhoodId != null ? 'neighborhood' : 'locality';
    const id = neighborhoodId ?? (cityChanged ? cityCode : null);
    const center = areas.data.features.find((f) => f.properties.type === type && f.properties.id === id)?.properties
      .center;
    const zoom = type === 'neighborhood' ? ZOOM.neighborhood : ZOOM.city;
    if (center) setFly({ key: Date.now(), lat: center[1], lon: center[0], zoom });
  }, [cityCode, neighborhoodId, areas.data]); // biome-ignore lint/correctness/useExhaustiveDependencies: intentional narrow deps

  const flyTo = (target: FlyTarget, sel: Selection) => {
    flown.current = `${sel.cityCode}:${sel.neighborhoodId}`;
    setFly(target);
  };
  const fitDistrict = (id: number, inCity?: number) => {
    if (inCity != null) flown.current = `${inCity}:null`; // the district move wins over the city move
    setFit({ id, key: Date.now() });
  };

  return { fit, fitDistrict, fly, flyTo };
}
