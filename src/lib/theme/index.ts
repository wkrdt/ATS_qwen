/**
 * Theme Engine - Day/Night/System themes (PRD §7 Users.themePref)
 * Persists to localStorage and syncs with profile
 */

export type ThemePreference = 'day' | 'night' | 'system';
export type ActiveTheme = 'light' | 'dark';

const LS_THEME_KEY = 'talentledger.theme';
const DATA_THEME_ATTR = 'data-theme';

class ThemeEngine {
  private currentPreference: ThemePreference = 'system';
  private activeTheme: ActiveTheme = 'light';
  private mediaQuery: MediaQueryList | null = null;
  
  constructor() {
    // Only initialize mediaQuery in browser environment
    if (typeof window !== 'undefined' && window.matchMedia) {
      this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    }
  }
  
  /**
   * Initialize theme engine
   * Loads persisted preference and applies theme
   */
  init(): void {
    this.loadPersistedPreference();
    this.applyTheme();
    
    // Listen for system theme changes
    if (this.mediaQuery) {
      this.mediaQuery.addEventListener('change', () => {
        if (this.currentPreference === 'system') {
          this.applyTheme();
        }
      });
    }
  }
  
  /**
   * Set theme preference and persist
   */
  setPreference(pref: ThemePreference): void {
    this.currentPreference = pref;
    this.persistPreference(pref);
    this.applyTheme();
  }
  
  getPreference(): ThemePreference {
    return this.currentPreference;
  }
  
  getActiveTheme(): ActiveTheme {
    return this.activeTheme;
  }
  
  /**
   * Apply the current theme to document
   */
  private applyTheme(): void {
    let theme: ActiveTheme;
    
    if (this.currentPreference === 'system') {
      theme = this.mediaQuery?.matches ? 'dark' : 'light';
    } else {
      theme = this.currentPreference === 'night' ? 'dark' : 'light';
    }
    
    this.activeTheme = theme;
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute(DATA_THEME_ATTR, theme);
    }
  }
  
  /**
   * Load persisted preference from localStorage
   */
  private loadPersistedPreference(): void {
    try {
      const raw = localStorage.getItem(LS_THEME_KEY);
      if (raw === 'day' || raw === 'night' || raw === 'system') {
        this.currentPreference = raw;
      }
    } catch {
      // Ignore errors
    }
    
    // Default to system if no preference stored
    if (!this.currentPreference) {
      this.currentPreference = 'system';
    }
  }
  
  /**
   * Persist preference to localStorage
   */
  private persistPreference(pref: ThemePreference): void {
    localStorage.setItem(LS_THEME_KEY, pref);
  }
  
  /**
   * Toggle between light and dark (for quick switch button)
   */
  toggle(): void {
    const newPref: ThemePreference = this.activeTheme === 'dark' ? 'day' : 'night';
    this.setPreference(newPref);
  }
}

// Singleton instance
export const themeEngine = new ThemeEngine();

// React hook helper
export function useTheme() {
  return {
    preference: themeEngine.getPreference(),
    activeTheme: themeEngine.getActiveTheme(),
    setPreference: themeEngine.setPreference.bind(themeEngine),
    toggle: themeEngine.toggle.bind(themeEngine),
  };
}
