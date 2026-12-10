import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/Button';

import s from './Header.module.css';

export function Header({ onAbout }: { onAbout: () => void }) {
  const { i18n, t } = useTranslation();
  const other = i18n.language === 'he' ? 'en' : 'he';
  return (
    <header className={s.header}>
      <div>
        <h1 className={s.title}>{t('title')}</h1>
        <p className={s.subtitle}>{t('subtitle')}</p>
      </div>
      <nav className={s.nav}>
        <Button variant="link" onClick={onAbout}>
          {t('about')}
        </Button>
        <Button variant="pill" lang={other} onClick={() => i18n.changeLanguage(other)}>
          {other === 'en' ? 'English' : 'עברית'}
        </Button>
      </nav>
    </header>
  );
}
