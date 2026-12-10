import { useTranslation } from 'react-i18next';

import { compactMoney } from '@/lib/format';

import { NO_DATA, RAMP } from './colorScale';

import s from './Map.module.css';

export function MapLegend({ breaks }: { breaks: number[] }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  const label = (i: number) =>
    i === 0
      ? `< ${compactMoney(breaks[0], lang)}`
      : i === RAMP.length - 1
        ? `> ${compactMoney(breaks[3], lang)}`
        : `${compactMoney(breaks[i - 1], lang)} – ${compactMoney(breaks[i], lang)}`;
  return (
    <div className={s.legend} dir={i18n.dir()}>
      <div className={s.legendTitle}>{t('legend')}</div>
      {breaks.length === 4 &&
        RAMP.map((c, i) => (
          <div key={c} className={s.legendRow}>
            <span className={s.swatch} style={{ background: c }} />
            {label(i)}
          </div>
        ))}
      <div className={s.legendRow}>
        <span className={s.swatch} style={{ background: NO_DATA }} />
        {t('noData')}
      </div>
    </div>
  );
}
