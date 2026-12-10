import type { CheckResponse } from '@madlan/shared';

import { lazy, memo, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { signedPct } from '@/lib/format';

import { RangeBar } from './RangeBar';
import { SampleComparison } from './SampleComparison';

import s from './Price.module.css';
import ui from '@/components/ui/ui.module.css';

const TrendChart = lazy(() => import('@/components/charts/TrendChart'));

// memo: the panel re-renders on every keystroke; the result and its chart only change with a new answer.
export const PriceResult = memo(function PriceResult({ r }: { r: CheckResponse }) {
  const { t } = useTranslation();
  const f = r.facts;
  const missing = r.parse.missing.filter((m) => m !== 'neighborhoodId' || r.parse.source !== 'form');
  return (
    <section className={s.result} data-testid="result">
      <div className={s.parse}>
        {t(`parsedBy.${r.parse.source}`)}
        {missing.length > 0 && <> · {t('missing', { fields: missing.map((m) => t(`fields.${m}`)).join(', ') })}</>}
      </div>
      {r.parse.note === 'llm_unavailable' && <p className={ui.notice}>{t('llmDown')}</p>}

      {!f ? (
        <p className={ui.notice}>{r.explanation.text}</p>
      ) : (
        <>
          <div className={s.headline}>
            <h2 className={s.verdict}>
              {t(`verdict.${f.verdict}`)}
              {f.diffPct != null && (
                <span className={s.diff}>
                  {' '}
                  (<bdi dir="ltr">{signedPct(f.diffPct)}</bdi>)
                </span>
              )}
            </h2>
            <span className={`${s.badge} ${s[`conf-${f.confidence}`]}`}>
              {t('confidence.label')}: {t(`confidence.${f.confidence}`)}
            </span>
          </div>
          <div className={s.scope}>
            {f.areaName}
            {f.areaLevel === 'neighborhood' ? `, ${f.cityName}` : ''} · {t(`level.${f.areaLevel}`)} ·{' '}
            {t(`bucket.${f.bucket}`)}
          </div>

          <RangeBar asking={f.askingPrice} avg={f.baseline} high={f.high} low={f.low} />
          <div className={`${ui.muted} ${ui.small}`}>
            {t('basedOn', { from: `\u2066${f.windowFrom}`, quarters: f.quarters, to: `${f.windowTo}\u2069` })}
          </div>

          <blockquote className={s.explanation}>
            {r.explanation.text}
            <footer className={`${s.src} ${s[`src-${r.explanation.source}`]}`}>
              {t(`explSource.${r.explanation.source}`)}
            </footer>
          </blockquote>

          <ErrorBoundary fallback={null}>
            <Suspense fallback={<div className={s.chartSkeleton} />}>
              <TrendChart series={r.series} />
            </Suspense>
          </ErrorBoundary>

          {f.yearChangePct != null && (
            <div className={ui.small}>
              {t('yearChange')}: <bdi dir="ltr">{signedPct(f.yearChangePct)}</bdi>
            </div>
          )}
          <SampleComparison f={f} />
        </>
      )}
    </section>
  );
});
