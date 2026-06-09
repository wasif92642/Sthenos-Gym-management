import { createContext, useContext, useState, useEffect } from 'react';
import { templateAPI } from '../services/api';

const ThemeContext = createContext(null);

export const DEFAULT_THEME = {
  gym_name: 'STHENOS GYM',
  app_logo_path: '',
  theme_primary: '#e94560',
  theme_accent: '#ff6b6b',
  theme_bg_primary: '#0f172a',
  theme_bg_secondary: '#1e293b',
};

function applyTheme(settings) {
  const root = document.documentElement;
  root.style.setProperty('--accent', settings.theme_primary || DEFAULT_THEME.theme_primary);
  root.style.setProperty('--accent-hover', settings.theme_accent || settings.theme_primary || DEFAULT_THEME.theme_accent);
  root.style.setProperty('--bg-primary', settings.theme_bg_primary || DEFAULT_THEME.theme_bg_primary);
  root.style.setProperty('--bg-secondary', settings.theme_bg_secondary || DEFAULT_THEME.theme_bg_secondary);
  root.style.setProperty('--bg-card', settings.theme_bg_secondary || DEFAULT_THEME.theme_bg_secondary);
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [loading, setLoading] = useState(true);

  const loadTheme = async () => {
    try {
      const res = await templateAPI.getPublicGymSettings();
      const merged = { ...DEFAULT_THEME, ...res.data.data };
      setTheme(merged);
      applyTheme(merged);
    } catch {
      applyTheme(DEFAULT_THEME);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadTheme(); }, []);

  const updateTheme = (settings) => {
    const merged = { ...theme, ...settings };
    setTheme(merged);
    applyTheme(merged);
  };

  return (
    <ThemeContext.Provider value={{ theme, loading, updateTheme, reloadTheme: loadTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
