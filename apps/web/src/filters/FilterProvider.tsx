import { createContext, type ReactNode, use } from 'react';

import { useSelector } from '@tanstack/react-form';

import type { FlyTarget, Selection } from '@/components/map/types';
import { usePriceForm } from '@/components/price/usePriceForm';
import { useMeta } from '@/hooks/queries';

import { useDistrict } from './useDistrict';
import { useMapCamera } from './useMapCamera';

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

  const pickCity = (v: null | number) => {
    if (v !== form.state.values.cityCode) form.setFieldValue('neighborhoodId', null); // belongs to the old city
    form.setFieldValue('cityCode', v);
  };
  /** `inCity` comes with a map click, which also moves the form to that city. */
  const pickQuarter = (id: null | number, inCity?: number) => {
    if (inCity != null) fill({ cityCode: inCity, neighborhoodId: null });
    else if (neighborhood && neighborhood.quarterId !== id) form.setFieldValue('neighborhoodId', null);
    setDistrict(id, inCity);
    if (id != null) fitDistrict(id, inCity);
  };
  /** Map click or check result: fills the form and moves the map. */
  const selectArea = (sel: Selection, target: FlyTarget) => {
    flyTo(target, sel);
    fill(sel);
  };

  const selected: null | Selection = cityCode == null ? null : { cityCode, neighborhoodId };

  return { city, fill, fit, fly, form, pickCity, pickQuarter, quarterId, selectArea, selected };
}

const FilterContext = createContext<null | ReturnType<typeof useFilterState>>(null);

export function FilterProvider({ children }: { children: ReactNode }) {
  return <FilterContext value={useFilterState()}>{children}</FilterContext>;
}

export function useFilters() {
  const filters = use(FilterContext);
  if (!filters) throw new Error('useFilters needs a FilterProvider');
  return filters;
}
