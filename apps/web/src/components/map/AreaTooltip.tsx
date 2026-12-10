import type { AreaFeatureProps } from '@madlan/shared';

import { useTranslation } from 'react-i18next';
import { Tooltip } from 'react-leaflet';

import { compactMoney, placeName, signedPct } from '@/lib/format';

import s from './Map.module.css';
import ui from '@/components/ui/ui.module.css';

export function AreaTooltip({ p, sticky }: { p: AreaFeatureProps; sticky?: boolean }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  return (
    <Tooltip direction="top" offset={[0, -6]} sticky={sticky}>
      <div className={s.tip} dir={i18n.dir()}>
        <strong>{placeName(p, lang)}</strong>
        {!p.nameEn && lang === 'en' && <span className={ui.muted}> (he)</span>}
        <div>{p.baseline != null ? `${t('avg')}: ${compactMoney(p.baseline, lang)}` : t('noData')}</div>
        {p.yearChangePct != null && (
          <div className={ui.muted}>
            {t('yearChange')}: <bdi dir="ltr">{signedPct(p.yearChangePct)}</bdi>
          </div>
        )}
      </div>
    </Tooltip>
  );
}
