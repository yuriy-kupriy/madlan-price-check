import { memo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { GeoJSON, Pane, Tooltip, useMap } from 'react-leaflet';

import { geoJSON } from 'leaflet';
import { clamp } from 'lodash-es';

import { useQuarters } from '@/hooks/queries';
import { quarterName } from '@/lib/format';

import { ZOOM } from './types';

import s from './Map.module.css';

/** Moves to a picked district, between the city and neighborhood zoom levels. */
export function FitQuarter({ fit }: { fit: null | { id: number } }) {
  const map = useMap();
  const quarters = useQuarters().data;
  useEffect(() => {
    const f = quarters?.features.find((q) => q.properties.id === fit?.id);
    if (!f) return;
    const bounds = geoJSON(f).getBounds();
    const [min, max] = ZOOM.district;
    map.flyTo(bounds.getCenter(), clamp(map.getBoundsZoom(bounds), min, max), { duration: 0.8 });
  }, [fit, quarters, map]);
  return null;
}

/**
 * Outlines and labels sit above the neighborhood fills and take no clicks, except the label itself.
 * A transparent copy underneath catches clicks on ground no neighborhood covers.
 */
export const QuarterLayer = memo(function QuarterLayer({
  onPick,
  selected,
}: {
  onPick: (id: number, cityCode: number) => void;
  selected: null | number;
}) {
  const { i18n, t } = useTranslation();
  const features = useQuarters().data?.features ?? [];
  return (
    <>
      <Pane name="quarter-areas" style={{ zIndex: 390 }}>
        {features.map((f) => (
          <GeoJSON
            key={f.properties.id}
            style={{ fillOpacity: 0, stroke: false }}
            data={f}
            eventHandlers={{ click: () => onPick(f.properties.id, f.properties.cityCode) }}
          />
        ))}
      </Pane>
      <Pane name="quarters" style={{ pointerEvents: 'none', zIndex: 450 }}>
        {features.map((f) => {
          const sel = f.properties.id === selected;
          return (
            // GeoJSON styles are applied on mount, hence the selection in the key
            <GeoJSON
              key={`${f.properties.id}-${sel}`}
              style={
                sel
                  ? { color: '#c2410c', fill: false, weight: 4 }
                  : { color: '#191919', dashArray: '6 4', fill: false, weight: 2 }
              }
              data={f}
              interactive={false}
            >
              <Tooltip
                className={`${s.quarterLabel} ${sel ? s.quarterSelected : ''}`}
                direction="center"
                eventHandlers={{ click: () => onPick(f.properties.id, f.properties.cityCode) }}
                interactive
                permanent
              >
                {quarterName(f.properties, i18n.language, t)}
              </Tooltip>
            </GeoJSON>
          );
        })}
      </Pane>
    </>
  );
});
