import { syncAndroidSystemBars } from './android';

export type ThemeMode = 'system' | 'light' | 'dark' | 'oled';
export type AccentPreset = 'indigo' | 'blue' | 'emerald' | 'amber' | 'rose';

const THEME_STORAGE_KEY = 'openart_theme';
const ACCENT_STORAGE_KEY = 'openart_accent';

export const ACCENT_PRESETS: { id: AccentPreset; label: string; hex: string }[] = [
  { id: 'indigo', label: 'Indigo', hex: '#6366f1' },
  { id: 'blue', label: 'Blue', hex: '#3b82f6' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'rose', label: 'Rose', hex: '#ec4899' },
];

export function getSystemResolvedTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function getStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'oled' || stored === 'system') {
      return stored;
    }
  } catch {
    // Non-critical fallback
  }
  return 'dark';
}

export function getStoredAccent(): AccentPreset {
  if (typeof window === 'undefined') return 'indigo';
  try {
    const stored = localStorage.getItem(ACCENT_STORAGE_KEY);
    if (
      stored === 'indigo' ||
      stored === 'blue' ||
      stored === 'emerald' ||
      stored === 'amber' ||
      stored === 'rose'
    ) {
      return stored;
    }
  } catch {
    // ignore
  }
  return 'indigo';
}

export function applyTheme(mode: ThemeMode): 'light' | 'dark' | 'oled' {
  const resolved = mode === 'system' ? getSystemResolvedTheme() : mode;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
    if (resolved === 'dark' || resolved === 'oled') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    syncAndroidSystemBars(resolved);
  }
  return resolved;
}

export function applyAccent(accent: AccentPreset): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-accent', accent);
  }
}

export function setTheme(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
  applyTheme(mode);
}

export function setAccent(accent: AccentPreset): void {
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, accent);
  } catch {
    // ignore
  }
  applyAccent(accent);
}

export function initTheme(): () => void {
  applyTheme(getStoredTheme());
  applyAccent(getStoredAccent());

  if (typeof window !== 'undefined' && window.matchMedia) {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (getStoredTheme() === 'system') {
        applyTheme('system');
      }
    };
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }

  return () => {};
}
