import type { TFunction } from 'i18next';

import type { AreaFeatureProps } from '@madlan/shared';

import { Tooltip } from 'react-leaflet';

import { compactMoney, placeName, signedPct } from '@/lib/format';

import s from './Map.module.css';
import ui from '@/components/ui/ui.module.css';

interface Props {
  dir: string;
  lang: string;
  p: AreaFeatureProps;
  sticky?: boolean;
  t: TFunction;
}

const TOOLTIP_OFFSET: [number, number] = [0, -6];

export function AreaTooltip({ dir, lang, p, sticky, t }: Props) {
  return (
    <Tooltip direction="top" offset={TOOLTIP_OFFSET} sticky={sticky}>
      <div className={s.tip} dir={dir}>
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
