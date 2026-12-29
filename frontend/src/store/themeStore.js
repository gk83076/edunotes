import { create } from 'zustand';

const STORAGE_KEY = 'color-scheme';

function getInitialPreference() {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage restriction
  }
  return 'system';
}

function getSystemIsDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyMetaColorScheme(pref) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const value = pref === 'light' || pref === 'dark' ? pref : 'light dark';
  if (meta) {
    meta.content = value;
  }
  const isDark = pref === 'dark' || (pref === 'system' && getSystemIsDark());
  document.documentElement.classList.toggle('dark', isDark);
}

export const useThemeStore = create((set, get) => ({
  preference: getInitialPreference(), // 'system' | 'light' | 'dark'
  systemIsDark: getSystemIsDark(),

  setPreference: (pref) => {
    const normalized = pref === 'light' || pref === 'dark' ? pref : 'system';
    try {
      if (normalized === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, normalized);
      }
    } catch {
      // Ignore storage write failure
    }
    applyMetaColorScheme(normalized);
    set({ preference: normalized });
  },

  toggleLightDark: () => {
    const { preference, systemIsDark } = get();
    const currentlyDark = preference === 'dark' || (preference === 'system' && systemIsDark);
    const target = currentlyDark ? 'light' : 'dark';
    // Revert to system when toggling back to match current system preference
    if ((target === 'dark' && systemIsDark) || (target === 'light' && !systemIsDark)) {
      get().setPreference('system');
    } else {
      get().setPreference(target);
    }
  },

  syncFromSystem: () => {
    const sysDark = getSystemIsDark();
    applyMetaColorScheme(get().preference);
    set({ systemIsDark: sysDark });
  },
}));

// Initialize DOM state and listen for OS / cross-tab changes
if (typeof window !== 'undefined') {
  applyMetaColorScheme(useThemeStore.getState().preference);
  window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
    useThemeStore.getState().syncFromSystem();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
      applyMetaColorScheme(next);
      useThemeStore.setState({ preference: next });
    }
  });
}
