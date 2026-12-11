import type { Facts } from '@madlan/shared';

import { useTranslation } from 'react-i18next';

import { ltr, money, signedPct } from '@/lib/format';

import s from './Price.module.css';

/** The unverified Madlan sample, shown next to (never inside) the calculation. */
export function SampleComparison({ f }: { f: Facts }) {
  const { i18n, t } = useTranslation();
  if (f.sampleMedian == null) return null;
  const diff = Math.round(((f.sampleMedian - f.baseline) / f.baseline) * 100);
  return (
    <div className={s.sample}>
      <strong>{t('sampleTitle')}</strong>
      <div>
        {t('sampleText', {
          count: f.sampleCount,
          diff: ltr(signedPct(diff)),
          median: money(f.sampleMedian, i18n.language),
        })}
      </div>
    </div>
  );
}
