import { createContext, type ReactNode, use, useCallback, useMemo } from 'react';

import { useSelector } from '@tanstack/react-form';

import type { FlyTarget, Selection } from '@/components/map/types';
import { usePriceForm } from '@/components/price/usePriceForm';
import { useMeta } from '@/hooks/queries';

import { useDistrict } from './useDistrict';
import { useMapCamera } from './useMapCamera';

interface MapCameraState {
  fit: null | { id: number };
  fly: FlyTarget | null;
}

/** The location filter shared by the form and the map. City and neighborhood live in the form; the rest is here. */
function useFilterState() {
  const { fill, form } = usePriceForm();
  const meta = useMeta();
  const cityCode = useSelector(form.store, (st) => st.values.cityCode);
  const neighborhoodId = useSelector(form.store, (st) => st.values.neighborhoodId);
  const city = meta.data?.cities.find((c) => c.id === cityCode);
  const neighborhood = city?.neighborhoods.find((n) => n.id === neighborhoodId);

  const [quarterId, setDistrict] = useDistrict(city, cityCode, neighborhood?.quarterId ?? null);
  const { fit, fitDistrict, fly, flyTo } = useMapCamera(cityCode, neighborhoodId);

  const pickCity = useCallback(
    (v: null | number) => {
      if (v !== form.state.values.cityCode) form.setFieldValue('neighborhoodId', null); // belongs to the old city
      form.setFieldValue('cityCode', v);
    },
    [form],
  );
  /** `inCity` comes with a map click, which also moves the form to that city. */
  const pickQuarter = useCallback(
    (id: null | number, inCity?: number) => {
      if (inCity != null) fill({ cityCode: inCity, neighborhoodId: null });
      else if (neighborhood && neighborhood.quarterId !== id) form.setFieldValue('neighborhoodId', null);
      setDistrict(id, inCity);
      if (id != null) fitDistrict(id, inCity);
    },
    [fill, fitDistrict, form, neighborhood, setDistrict],
  );
  /** Map click or check result: fills the form and moves the map. */
  const selectArea = useCallback(
    (sel: Selection, target: FlyTarget) => {
      flyTo(target, sel);
      fill(sel);
    },
    [fill, flyTo],
  );

  const selected: null | Selection = useMemo(
    () => (cityCode == null ? null : { cityCode, neighborhoodId }),
    [cityCode, neighborhoodId],
  );

  const filters = useMemo(
    () => ({ city, fill, form, pickCity, pickQuarter, quarterId, selectArea, selected }),
    [city, fill, form, pickCity, pickQuarter, quarterId, selectArea, selected],
  );
  const camera = useMemo<MapCameraState>(() => ({ fit, fly }), [fit, fly]);

  return { camera, filters };
}

const FilterContext = createContext<null | ReturnType<typeof useFilterState>['filters']>(null);
const MapCameraContext = createContext<MapCameraState | null>(null);

export function FilterProvider({ children }: { children: ReactNode }) {
  const { camera, filters } = useFilterState();
  return (
    <FilterContext value={filters}>
      <MapCameraContext value={camera}>{children}</MapCameraContext>
    </FilterContext>
  );
}

export function useFilters() {
  const filters = use(FilterContext);
  if (!filters) throw new Error('useFilters needs a FilterProvider');
  return filters;
}

export function useMapCameraState() {
  const camera = use(MapCameraContext);
  if (!camera) throw new Error('useMapCameraState needs a FilterProvider');
  return camera;
}
