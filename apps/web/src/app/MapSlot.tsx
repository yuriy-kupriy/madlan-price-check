import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { useFilters, useMapCameraState } from '@/filters/FilterProvider';

import s from './App.module.css';
import ui from '@/components/ui/ui.module.css';

// Code-split: the panel renders immediately; Leaflet loads in its own chunk.
const MapView = lazy(() => import('@/components/map/MapView'));

/** Connects the map to the shared filter, and keeps a map failure from taking the page down. */
export function MapSlot() {
  const { t } = useTranslation();
  const { pickQuarter, quarterId, selectArea, selected } = useFilters();
  const { fit, fly } = useMapCameraState();
  return (
    <div className={s.mapSlot}>
      <ErrorBoundary
        fallback={
          <p className={`${ui.notice} ${ui.error} ${ui.mapError}`} role="alert">
            {t('mapError')}
          </p>
        }
      >
        <Suspense fallback={null}>
          <MapView
            fit={fit}
            fly={fly}
            quarterId={quarterId}
            selected={selected}
            onPickQuarter={pickQuarter}
            onSelect={selectArea}
          />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
