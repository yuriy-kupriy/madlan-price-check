import { useEffect } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';

import type { FlyTarget } from './types';

export function FlyTo({ target }: { target: FlyTarget | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lon], target.zoom, { duration: 0.8 });
  }, [target, map]);
  return null;
}

export function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
  useMapEvents({ zoomend: (e) => onZoom(e.target.getZoom()) });
  return null;
}
