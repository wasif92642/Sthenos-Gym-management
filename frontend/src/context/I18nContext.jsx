import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { useTheme } from './ThemeContext';
import { LANGUAGES, TRANSLATIONS } from '../i18n/translations';
import { setFormatConfig } from '../utils/format';

const I18nContext = createContext(null);
const STORAGE_KEY = 'lang';

function detectInitialLanguage() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && TRANSLATIONS[saved]) return saved;
  const browser = (navigator.language || 'en').slice(0, 2);
  return TRANSLATIONS[browser] ? browser : 'en';
}

export function I18nProvider({ children }) {
  const { theme } = useTheme();
  const [lang, setLangState] = useState(detectInitialLanguage);

  // The gym-level default language applies only until the user picks their own.
  useEffect(() => {
    if (!localStorage.getItem(STORAGE_KEY) && theme?.language && TRANSLATIONS[theme.language]) {
      setLangState(theme.language);
    }
  }, [theme?.language]);

  const currency = theme?.currency || 'PKR';
  const locale = theme?.locale || 'en-PK';

  // Set during render so children formatting in this same pass see fresh values.
  setFormatConfig({ currency, locale });

  const meta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = meta.dir;
  }, [lang, meta.dir]);

  const setLang = useCallback((code) => {
    if (!TRANSLATIONS[code]) return;
    localStorage.setItem(STORAGE_KEY, code);
    setLangState(code);
  }, []);

  const t = useCallback((key, vars) => {
    let str = TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key;
    if (vars) {
      Object.entries(vars).forEach(([k, v]) => { str = str.replaceAll(`{${k}}`, String(v)); });
    }
    return str;
  }, [lang]);

  const value = useMemo(
    () => ({ lang, setLang, t, dir: meta.dir, languages: LANGUAGES, currency, locale }),
    [lang, setLang, t, meta.dir, currency, locale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
