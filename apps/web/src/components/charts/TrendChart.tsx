import type { QuarterPoint } from '@madlan/shared';
import { quarterLabel } from '@madlan/shared';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Toggle } from '@base-ui/react/toggle';
import { defineChart, dot, lineY, ruleX } from '@tanstack/charts';
import { d3Curve } from '@tanstack/charts/d3/shape';
import { whenFocused } from '@tanstack/charts/focus/mark';
import { Chart } from '@tanstack/charts/react/tooltip';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { scalePoint } from '@tanstack/charts/scales/point';
import { tooltip } from '@tanstack/charts/tooltip';
import { curveMonotoneX } from 'd3-shape';

import { compactMoney, money } from '@/lib/format';

import s from './TrendChart.module.css';
import ui from '@/components/ui/ui.module.css';

const SERIES = '#257de0'; // categorical slot 1 / sequential 450
const GRID = '#e7e7e7';
const AXIS = '#666666';
const BASELINE = '#c2c2c2';

/** Lazy-loaded (TanStack Charts). One series, so no legend: the caption names it. Table view for accessibility. */
export default function TrendChart({ series }: { series: QuarterPoint[] }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  const [table, setTable] = useState(false);
  if (series.length < 2) return null;
  const data = series.map((p) => ({ ...p, label: quarterLabel(p.quarter) }));
  const prices = data.map((p) => p.adjustedPrice);
  const xy = { x: 'label', y: 'adjustedPrice' } as const;
  const point = { ...xy, fill: SERIES, stroke: '#fff', strokeWidth: 2 };
  const definition = defineChart({
    focus: 'nearest-x',
    marks: [
      whenFocused(ruleX(data, { stroke: BASELINE, x: 'label' }), { match: 'x' }),
      lineY(data, { ...xy, curve: d3Curve(curveMonotoneX), stroke: SERIES, strokeWidth: 2 }),
      dot(data, { ...point, r: 3 }),
      whenFocused(dot(data, { ...point, r: 5 }), { match: 'x' }),
    ],
    maxFocusDistance: Number.POSITIVE_INFINITY,
    scales: {
      x: {
        axis: { line: { stroke: BASELINE, strokeOpacity: 1 }, ticks: { size: 0 } },
        scale: () => scalePoint().padding(0.2),
      },
      y: {
        axis: { line: false, ticks: { count: 4, format: (v: number) => compactMoney(v, lang), size: 0 } },
        grid: { stroke: GRID, strokeOpacity: 1 },
        scale: scaleLinear().domain([Math.min(...prices) - 100000, Math.max(...prices) + 100000]),
        side: 'right',
      },
    },
    theme: { focusRing: false, foreground: AXIS, muted: AXIS },
    tooltip,
  });

  return (
    <figure className={s.trend}>
      <figcaption className={s.caption}>
        {t('trend')}
        <Toggle className={`${ui.button} ${ui.link}`} pressed={table} onPressedChange={setTable}>
          {t('trendTable')}
        </Toggle>
      </figcaption>
      {table ? (
        <table className={ui.dataTable}>
          <thead>
            <tr>
              <th>{t('quarter')}</th>
              <th>{t('nominal')}</th>
              <th>{t('adjusted')}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.quarter}>
                <td>{p.label}</td>
                <td>{money(p.avgPrice, lang)}</td>
                <td>{money(p.adjustedPrice, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        // Time runs left→right in both languages.
        <div className={s.chart} dir="ltr">
          <Chart
            ariaLabel={t('trend')}
            definition={definition}
            height={170}
            renderTooltipBody={({ primaryPoint }) => primaryPoint && <TrendTooltip p={primaryPoint.datum} />}
          />
        </div>
      )}
    </figure>
  );
}

function TrendTooltip({ p }: { p: QuarterPoint & { label: string } }) {
  const { i18n, t } = useTranslation();
  return (
    <div className={s.tip} dir={i18n.dir()}>
      <strong>{p.label}</strong>
      <div>
        {t('adjusted')}: {money(p.adjustedPrice, i18n.language)}
      </div>
      <div className={ui.muted}>
        {t('nominal')}: {money(p.avgPrice, i18n.language)}
      </div>
    </div>
  );
}
