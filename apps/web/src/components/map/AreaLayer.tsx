import type { TFunction } from 'i18next';
import type { LeafletMouseEvent } from 'leaflet';

import type { AreaFeatureProps } from '@madlan/shared';

import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, GeoJSON, Pane } from 'react-leaflet';

import type { AreaCollection } from '@/api/endpoints';
import { PALETTE } from '@/lib/palette';

import { AreaTooltip } from './AreaTooltip';
import { colorFor } from './colorScale';
import type { Selection } from './types';

interface FeatureProps {
  breaks: number[];
  dir: string;
  f: AreaCollection['features'][number];
  lang: string;
  onPick: (p: AreaFeatureProps, at: [number, number]) => void;
  sel: boolean;
  t: TFunction;
}

const AreaFeature = memo(function AreaFeature({ breaks, dir, f, lang, onPick, sel, t }: FeatureProps) {
  const p = f.properties;
  const fill = colorFor(p.baseline, breaks);
  const key = `${p.type}-${p.id}-${sel}`; // GeoJSON styles are applied on mount
  // 2px surface-colored edge separates adjacent fills; selection gets a thick pink ring, unlike the dark or orange district outlines.
  const style = {
    color: sel ? PALETTE.selected : PALETTE.surface,
    fillColor: fill,
    fillOpacity: p.baseline == null ? 0.35 : 0.7,
    weight: sel ? 5 : 2,
  };
  if (f.geometry.type !== 'Point') {
    const click = { click: (e: LeafletMouseEvent) => onPick(p, [e.latlng.lng, e.latlng.lat]) };
    return (
      <GeoJSON key={key} style={style} data={f} eventHandlers={click}>
        <AreaTooltip dir={dir} lang={lang} p={p} t={t} sticky />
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
      <AreaTooltip dir={dir} lang={lang} p={p} t={t} />
    </CircleMarker>
  );
});

interface Props {
  breaks: number[];
  features: AreaCollection['features'];
  onPick: (p: AreaFeatureProps, at: [number, number]) => void;
  selected: null | Selection;
}

const isSelected = (p: AreaFeatureProps, s: null | Selection) =>
  !!s && (p.type === 'locality' ? s.cityCode === p.id && !s.neighborhoodId : s.neighborhoodId === p.id);

/** District polygons where Nominatim had one; a circle at the official point otherwise. */
export const AreaLayer = memo(function AreaLayer({ breaks, features, onPick, selected }: Props) {
  const { i18n, t } = useTranslation();
  const dir = i18n.dir();
  const lang = i18n.language;
  const area = features.find((f) => f.geometry.type !== 'Point' && isSelected(f.properties, selected));
  return (
    <>
      {/* District outlines share edges with neighborhoods, so the selected one is drawn again above them. */}
      <Pane name="selected-area" style={{ pointerEvents: 'none', zIndex: 460 }}>
        {area && (
          <GeoJSON
            key={area.properties.id}
            style={{ color: PALETTE.selected, fillColor: PALETTE.selected, fillOpacity: 0.25, weight: 5 }}
            data={area}
            interactive={false}
          />
        )}
      </Pane>
      {features.map((f) => (
        <AreaFeature
          key={`${f.properties.type}-${f.properties.id}`}
          breaks={breaks}
          dir={dir}
          f={f}
          lang={lang}
          sel={isSelected(f.properties, selected)}
          t={t}
          onPick={onPick}
        />
      ))}
    </>
  );
});
