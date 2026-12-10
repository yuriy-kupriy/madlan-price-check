import type { AreaFeatureProps } from '@madlan/shared';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer } from 'react-leaflet';

import { AreaLayer } from './AreaLayer';
import { BaseTiles } from './BaseTiles';
import { FlyTo, ZoomWatcher } from './MapControllers';
import { MapLegend } from './MapLegend';
import { FitQuarter, QuarterLayer } from './QuarterLayer';
import { type FlyTarget, type Selection, ZOOM } from './types';
import { useAreaLayer } from './useAreaLayer';

import 'leaflet/dist/leaflet.css';

import s from './Map.module.css';
import ui from '@/components/ui/ui.module.css';

export interface MapViewProps {
  fit: null | { id: number; key: number };
  fly: FlyTarget | null;
  onPickQuarter: (id: number, cityCode: number) => void;
  onSelect: (s: Selection, f: FlyTarget) => void;
  quarterId: null | number;
  selected: null | Selection;
}

/** Lazy-loaded (Leaflet is the heaviest dependency). */
export default function MapView({ fit, fly, onPickQuarter, onSelect, quarterId, selected }: MapViewProps) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState(9);
  const { breaks, features, isError, layer } = useAreaLayer(zoom);

  const pick = (p: AreaFeatureProps, [lon, lat]: [number, number]) => {
    onSelect(
      { cityCode: p.cityCode, neighborhoodId: p.type === 'neighborhood' ? p.id : null },
      {
        key: Date.now(),
        lat,
        lon,
        zoom: p.type === 'locality' ? ZOOM.city : Math.max(zoom, ZOOM.neighborhood),
      },
    );
  };

  return (
    // Leaflet's controls and popups assume LTR; the page around it can be RTL.
    <div className={s.map} data-testid="map" dir="ltr">
      <MapContainer style={{ height: '100%', width: '100%' }} center={[31.95, 34.85]} maxZoom={16} minZoom={7} zoom={9}>
        <BaseTiles />
        <ZoomWatcher onZoom={setZoom} />
        <FlyTo target={fly} />
        <AreaLayer breaks={breaks} features={features} selected={selected} onPick={pick} />
        <FitQuarter fit={fit} />
        {layer === 'neighborhood' && <QuarterLayer selected={quarterId} onPick={onPickQuarter} />}
      </MapContainer>
      <MapLegend breaks={breaks} />
      {isError && (
        <p className={`${ui.notice} ${ui.error} ${s.mapError}`} role="alert">
          {t('error')}
        </p>
      )}
    </div>
  );
}
