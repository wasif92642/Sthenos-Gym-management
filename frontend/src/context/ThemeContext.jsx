import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { templateAPI } from '../services/api';

const ThemeContext = createContext(null);

export const DEFAULT_BRAND = '#c62839';
const LEGACY_BRANDS = ['#e94560']; // the previous built-in default; treated as "unset"

export const DEFAULT_THEME = {
  gym_name: 'STHENOS GYM',
  app_logo_path: '',
  theme_primary: DEFAULT_BRAND,
  theme_accent: DEFAULT_BRAND,
  theme_bg_primary: '',
  theme_bg_secondary: '',
};

const MODE_KEY = 'theme-mode';

function initialMode() {
  const saved = localStorage.getItem(MODE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function normalizeBrand(color) {
  if (!color || LEGACY_BRANDS.includes(String(color).toLowerCase())) return DEFAULT_BRAND;
  return color;
}

// Surfaces come from light/dark mode; only the brand colour is configurable.
function applyBrand(settings) {
  document.documentElement.style.setProperty('--accent', normalizeBrand(settings.theme_primary));
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [loading, setLoading] = useState(true);
  const [mode, setModeState] = useState(initialMode);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode);
  }, [mode]);

  const setMode = useCallback((next) => {
    localStorage.setItem(MODE_KEY, next);
    setModeState(next);
  }, []);

  const toggleMode = useCallback(() => setMode(mode === 'dark' ? 'light' : 'dark'), [mode, setMode]);

  const loadTheme = async () => {
    try {
      const res = await templateAPI.getPublicGymSettings();
      const merged = { ...DEFAULT_THEME, ...res.data.data };
      merged.theme_primary = normalizeBrand(merged.theme_primary);
      setTheme(merged);
      applyBrand(merged);
    } catch {
      applyBrand(DEFAULT_THEME);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadTheme(); }, []);

  const updateTheme = (settings) => {
    const merged = { ...theme, ...settings };
    merged.theme_primary = normalizeBrand(merged.theme_primary);
    setTheme(merged);
    applyBrand(merged);
  };

  return (
    <ThemeContext.Provider value={{ theme, loading, updateTheme, reloadTheme: loadTheme, mode, setMode, toggleMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
