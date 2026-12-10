import type { LeafletMouseEvent } from 'leaflet';

import type { AreaFeatureProps } from '@madlan/shared';

import { CircleMarker, GeoJSON, Pane } from 'react-leaflet';

import type { AreaCollection } from '@/api/endpoints';

import { AreaTooltip } from './AreaTooltip';
import { colorFor } from './colorScale';
import type { Selection } from './types';

interface Props {
  breaks: number[];
  features: AreaCollection['features'];
  onPick: (p: AreaFeatureProps, at: [number, number]) => void;
  selected: null | Selection;
}

const isSelected = (p: AreaFeatureProps, s: null | Selection) =>
  !!s && (p.type === 'locality' ? s.cityCode === p.id && !s.neighborhoodId : s.neighborhoodId === p.id);

/** District polygons where Nominatim had one; a circle at the official point otherwise. */
export function AreaLayer({ breaks, features, onPick, selected }: Props) {
  const area = features.find((f) => f.geometry.type !== 'Point' && isSelected(f.properties, selected));
  return (
    <>
      {/* District outlines share edges with neighborhoods, so the selected one is drawn again above them. */}
      <Pane name="selected-area" style={{ pointerEvents: 'none', zIndex: 460 }}>
        {area && (
          <GeoJSON
            key={area.properties.id}
            style={{ color: '#db2777', fillColor: '#db2777', fillOpacity: 0.25, weight: 5 }}
            data={area}
            interactive={false}
          />
        )}
      </Pane>
      {features.map((f) => {
        const p = f.properties;
        const sel = isSelected(p, selected);
        const fill = colorFor(p.baseline, breaks);
        const key = `${p.type}-${p.id}-${sel}`; // GeoJSON styles are applied on mount
        // 2px surface-colored edge separates adjacent fills; selection gets a thick pink ring, unlike the dark or orange district outlines.
        const style = {
          color: sel ? '#db2777' : '#ffffff',
          fillColor: fill,
          fillOpacity: p.baseline == null ? 0.35 : 0.7,
          weight: sel ? 5 : 2,
        };
        if (f.geometry.type !== 'Point') {
          const click = { click: (e: LeafletMouseEvent) => onPick(p, [e.latlng.lng, e.latlng.lat]) };
          return (
            <GeoJSON key={key} style={style} data={f} eventHandlers={click}>
              <AreaTooltip p={p} sticky />
            </GeoJSON>
          );
        }
        // A Point feature's geometry is its own position, so markers don't depend on properties.center.
        const [lon, lat] = f.geometry.coordinates;
        const click = { click: () => onPick(p, [lon, lat]) };
        return (
          <CircleMarker
            key={key}
            center={[lat, lon]}
            eventHandlers={click}
            pathOptions={{ ...style, fillOpacity: p.baseline == null ? 0.5 : 0.9 }}
            radius={(p.type === 'locality' ? 13 : 7) + (sel ? 3 : 0)}
          >
            <AreaTooltip p={p} />
          </CircleMarker>
        );
      })}
    </>
  );
}
