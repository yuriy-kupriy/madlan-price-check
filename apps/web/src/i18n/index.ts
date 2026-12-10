import { initReactI18next } from 'react-i18next';

import i18n from 'i18next';

import en from './locales/en.json';
import he from './locales/he.json';

export type AppLang = 'en' | 'he';
// A browser that blocks storage throws on access; the page must still render, just without remembering.
let saved: null | string = null;
try {
  saved = localStorage.getItem('lang');
} catch {}

i18n.use(initReactI18next).init({
  fallbackLng: 'he',
  interpolation: { escapeValue: false },
  lng: saved === 'en' ? 'en' : 'he',
  resources: { en: { translation: en }, he: { translation: he } },
});

/** Keep <html lang/dir> and the tab title in sync with the UI language (RTL for Hebrew). */
const applyDir = (lng: string) => {
  document.documentElement.lang = lng;
  document.documentElement.dir = i18n.dir(lng);
  document.title = i18n.t('title');
};
applyDir(i18n.language);
i18n.on('languageChanged', (lng) => {
  try {
    localStorage.setItem('lang', lng);
  } catch {}
  applyDir(lng);
});

export default i18n;
