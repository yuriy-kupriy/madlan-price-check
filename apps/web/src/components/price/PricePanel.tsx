import { useTranslation } from 'react-i18next';

import { useFilters } from '@/filters/FilterProvider';
import { useMeta } from '@/hooks/queries';

import { PriceForm } from './PriceForm';
import { PriceResult } from './PriceResult';
import { usePriceSubmit } from './usePriceSubmit';

import s from './Price.module.css';
import ui from '@/components/ui/ui.module.css';

/** Connects the form to the shared filter and shows the answer. */
export function PricePanel() {
  const { t } = useTranslation();
  const { city, fill, form, pickCity, pickQuarter, quarterId, selectArea } = useFilters();
  const cities = useMeta().data?.cities ?? [];
  const { check, needLocation, reset, submit } = usePriceSubmit(form, fill, selectArea);

  return (
    <aside className={s.panel}>
      <PriceForm
        cities={cities}
        city={city}
        form={form}
        pending={check.isPending}
        quarterId={quarterId}
        onPickCity={pickCity}
        onPickQuarter={pickQuarter}
        onReset={() => {
          reset();
          pickQuarter(null); // the district is not form data
        }}
        onSubmit={submit}
      />
      <div aria-live="polite">
        {needLocation && <p className={ui.notice}>{t('needLocation')}</p>}
        {check.isError && (
          <p className={`${ui.notice} ${ui.error}`} role="alert">
            {t('error')}
          </p>
        )}
        {check.data && <PriceResult r={check.data} />}
      </div>
    </aside>
  );
}
