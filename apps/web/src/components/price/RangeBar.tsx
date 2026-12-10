import { useTranslation } from 'react-i18next';

import { money } from '@/lib/format';

import s from './Price.module.css';

interface Props {
  asking: null | number;
  avg: number;
  high: number;
  low: number;
}

/** Where the asking price sits relative to the official range. */
export function RangeBar({ asking, avg, high, low }: Props) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  const lo = Math.min(low, asking ?? low) * 0.97;
  const hi = Math.max(high, asking ?? high) * 1.03;
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  return (
    <div aria-label={t('range')}>
      <div className={s.track} dir="ltr">
        <div className={s.band} style={{ left: pos(low), width: `calc(${pos(high)} - ${pos(low)})` }} />
        <div className={s.mark} style={{ left: pos(avg) }} title={`${t('avg')} ${money(avg, lang)}`} />
        {asking != null && (
          <div
            className={`${s.mark} ${s.asking}`}
            style={{ left: pos(asking) }}
            title={`${t('asking')} ${money(asking, lang)}`}
          />
        )}
      </div>
      <div className={s.rangeLabels}>
        <span>
          {t('range')}: {money(low, lang)} – {money(high, lang)}
        </span>
        <span>
          {t('avg')}: <strong>{money(avg, lang)}</strong>
        </span>
        {asking != null && (
          <span>
            {t('asking')}: <strong>{money(asking, lang)}</strong>
          </span>
        )}
      </div>
    </div>
  );
}
