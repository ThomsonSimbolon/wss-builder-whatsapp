import { useEffect, useState } from 'react';
import { translations } from '../utils/translations';

export type TranslationKey = keyof typeof translations['id'];

export function useTranslation() {
  const [lang, setLang] = useState<'id' | 'en'>('id');

  useEffect(() => {
    const saved = localStorage.getItem('console-lang') as 'id' | 'en';
    if (saved) setLang(saved);

    const handleSync = () => {
      const current = localStorage.getItem('console-lang') as 'id' | 'en';
      if (current) setLang(current);
    };

    window.addEventListener('local-settings-changed', handleSync);
    return () => window.removeEventListener('local-settings-changed', handleSync);
  }, []);

  const t = (key: TranslationKey): string => {
    return translations[lang][key] || translations['id'][key] || String(key);
  };

  return { lang, t };
}
