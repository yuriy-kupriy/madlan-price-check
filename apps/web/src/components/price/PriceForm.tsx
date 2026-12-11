import type { MetaResponse } from '@madlan/shared';
import { PROPERTY_LIMITS } from '@madlan/shared/format';

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { Fieldset } from '@base-ui/react/fieldset';

import { Button } from '@/components/ui/Button';
import { ComboboxField } from '@/components/ui/ComboboxField';
import { NumberInput } from '@/components/ui/NumberInput';
import { SelectField } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { collator, locale as localeFor, placeName, quarterName } from '@/lib/format';

import type { PriceFormApi } from './usePriceForm';

import s from './Price.module.css';

interface Props {
  cities: MetaResponse['cities'];
  city: MetaResponse['cities'][number] | undefined;
  form: PriceFormApi;
  onPickCity: (id: null | number) => void;
  onPickQuarter: (id: null | number) => void;
  onReset: () => void;
  onSubmit: () => void;
  pending: boolean;
  quarterId: null | number;
}

export function PriceForm({
  cities,
  city,
  form,
  onPickCity,
  onPickQuarter,
  onReset,
  onSubmit,
  pending,
  quarterId,
}: Props) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  const locale = localeFor(lang);
  const cityOptions = useMemo(() => cities.map((c) => ({ label: placeName(c, lang), value: c.id })), [cities, lang]);
  const quarters = useMemo(
    () => (city?.quarters ?? []).map((q) => ({ label: quarterName(q, lang, t), value: q.id })),
    [city, lang, t],
  );
  const neighborhoods = useMemo(() => {
    const cmp = collator(lang);
    return (city?.neighborhoods ?? [])
      .filter((n) => quarterId == null || n.quarterId === quarterId)
      .map((n) => ({ label: placeName(n, lang), value: n.id }))
      .sort((a, b) => cmp.compare(a.label, b.label));
  }, [city, lang, quarterId]);

  return (
    <form
      className={s.form}
      // `step` on the number fields is for arrow keys; native validation would silently block e.g. 2,455,000.
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <form.Field name="text">
        {(f) => (
          <TextArea
            value={f.state.value}
            label={t('textLabel')}
            maxLength={PROPERTY_LIMITS.textMax}
            placeholder={t('textPlaceholder')}
            onChange={f.handleChange}
          />
        )}
      </form.Field>
      <Fieldset.Root className={s.grid}>
        <Fieldset.Legend className={`${s.or} ${s.wide}`}>{t('orForm')}</Fieldset.Legend>
        <form.Field name="cityCode">
          {(f) => (
            <SelectField
              value={f.state.value}
              label={t('city')}
              options={cityOptions}
              placeholder={t('any')}
              onChange={onPickCity}
            />
          )}
        </form.Field>
        <SelectField
          value={quarterId}
          disabled={!quarters.length}
          label={t('district')}
          options={quarters}
          placeholder={t('any')}
          onChange={onPickQuarter}
        />
        <div className={s.wide}>
          <form.Field name="neighborhoodId">
            {(f) => (
              <ComboboxField
                value={f.state.value}
                clearLabel={t('clear')}
                disabled={!city}
                emptyText={t('noMatches')}
                label={t('neighborhood')}
                openLabel={t('openList')}
                options={neighborhoods}
                placeholder={t('any')}
                onChange={f.handleChange}
              />
            )}
          </form.Field>
        </div>
        <form.Field name="rooms">
          {(f) => (
            <NumberInput
              value={f.state.value}
              label={t('rooms')}
              locale={locale}
              max={PROPERTY_LIMITS.rooms.max}
              min={PROPERTY_LIMITS.rooms.min}
              step={0.5}
              onChange={f.handleChange}
            />
          )}
        </form.Field>
        <form.Field name="sizeSqm">
          {(f) => (
            <NumberInput
              value={f.state.value}
              label={t('size')}
              locale={locale}
              max={PROPERTY_LIMITS.sizeSqm.max}
              min={PROPERTY_LIMITS.sizeSqm.min}
              onChange={f.handleChange}
            />
          )}
        </form.Field>
        <div className={s.wide}>
          <form.Field name="askingPrice">
            {(f) => (
              <NumberInput
                value={f.state.value}
                label={t('price')}
                locale={locale}
                min={PROPERTY_LIMITS.askingPrice.min}
                step={10_000}
                onChange={f.handleChange}
              />
            )}
          </form.Field>
        </div>
      </Fieldset.Root>
      <Button type="submit" className={s.submit} variant="primary" disabled={pending} focusableWhenDisabled>
        {pending ? t('checking') : t('check')}
      </Button>
      {/* disabled while pending: a late answer would fill the form again */}
      <Button disabled={pending} onClick={onReset}>
        {t('reset')}
      </Button>
    </form>
  );
}
