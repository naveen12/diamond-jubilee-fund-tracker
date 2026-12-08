import React from 'react';
import { useLanguage } from '../i18n/translations';

export function LanguageSwitcher({ fullWidth = false }: { fullWidth?: boolean }) {
  const { language, setLanguage } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language Switcher"
      className={`inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5 ${
        fullWidth ? 'w-full grid grid-cols-2' : 'shrink-0'
      }`}
    >
      <button
        type="button"
        onClick={() => setLanguage('en')}
        aria-pressed={language === 'en'}
        className={`px-2 py-0.5 rounded font-label text-label-sm transition-colors whitespace-nowrap ${
          language === 'en'
            ? 'bg-light-primary text-light-on-primary shadow-xs'
            : 'text-light-on-surface-variant hover:text-light-primary'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('te')}
        aria-pressed={language === 'te'}
        className={`px-2 py-0.5 rounded font-label text-label-sm transition-colors whitespace-nowrap ${
          language === 'te'
            ? 'bg-light-primary text-light-on-primary shadow-xs'
            : 'text-light-on-surface-variant hover:text-light-primary'
        }`}
      >
        తెలుగు
      </button>
    </div>
  );
}
