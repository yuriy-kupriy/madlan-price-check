import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DirectionProvider } from '@base-ui/react/direction-provider';

import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { Header } from '@/components/layout/Header';
import { PricePanel } from '@/components/price/PricePanel';
import { FilterProvider } from '@/filters/FilterProvider';

import { MapSlot } from './MapSlot';

import s from './App.module.css';
import ui from '@/components/ui/ui.module.css';

// Code-split: the dialog loads in its own chunk.
const AboutDialog = lazy(() => import('@/components/about/AboutDialog'));

export function App() {
  const { i18n, t } = useTranslation();
  const [about, setAbout] = useState(false);
  const [aboutLoaded, setAboutLoaded] = useState(false); // stay mounted after first open so the close animation runs
  return (
    <DirectionProvider direction={i18n.dir()}>
      <div className={s.app}>
        <Header
          onAbout={() => {
            setAboutLoaded(true);
            setAbout(true);
          }}
        />
        {aboutLoaded && (
          // The dialog itself renders in a portal; only the failure notice shows here, under the header.
          <ErrorBoundary
            fallback={
              <p className={`${ui.notice} ${ui.error}`} role="alert">
                {t('aboutError')}
              </p>
            }
          >
            <Suspense fallback={null}>
              <AboutDialog open={about} onOpenChange={setAbout} />
            </Suspense>
          </ErrorBoundary>
        )}
        <FilterProvider>
          <main className={s.main}>
            <PricePanel />
            <MapSlot />
          </main>
        </FilterProvider>
      </div>
    </DirectionProvider>
  );
}
