/**
 * i18n Engine - Localization support (PRD §7 Users.locale)
 * Supports EN/ID with locale parity requirement
 */

export type Locale = 'en' | 'id';

export interface TranslationMap {
  [key: string]: {
    en: string;
    id: string;
  };
}

// Core translations for Chunk 0
const CORE_TRANSLATIONS: TranslationMap = {
  // App name and branding
  'app.name': { en: 'TAPAK', id: 'TAPAK' },
  'app.tagline': { en: 'Recruitment Tracker', id: 'Pelacak Rekrutmen' },
  
  // Navigation
  'nav.dashboard': { en: 'Dashboard', id: 'Dasbor' },
  'nav.companies': { en: 'Companies', id: 'Perusahaan' },
  'nav.positions': { en: 'Positions', id: 'Posisi' },
  'nav.candidates': { en: 'Candidates', id: 'Kandidat' },
  'nav.settings': { en: 'Settings', id: 'Pengaturan' },
  'nav.help': { en: 'Help', id: 'Bantuan' },
  'nav.setup': { en: 'Backend Setup', id: 'Pengaturan Backend' },
  
  // Auth gate
  'auth.gate.title': { en: 'Sign in to TAPAK', id: 'Masuk ke TAPAK' },
  'auth.gate.subtitle': { en: 'Enter your email to continue', id: 'Masukkan email Anda untuk melanjutkan' },
  'auth.gate.button': { en: 'Continue', id: 'Lanjutkan' },
  'auth.gate.error': { en: 'Access denied. Please contact your administrator.', id: 'Akses ditolak. Hubungi administrator Anda.' },
  
  // Disclaimer modal
  'disclaimer.title': { en: 'Important Notice', id: 'Pemberitahuan Penting' },
  'disclaimer.version': { en: 'Version', id: 'Versi' },
  'disclaimer.accept': { en: 'I Accept', id: 'Saya Terima' },
  'disclaimer.about': { en: 'About TAPAK', id: 'Tentang TAPAK' },
  'disclaimer.content': { 
    en: 'This is a recruitment tracking tool for authorized users only. All data is stored securely. By accepting, you agree to use this system responsibly and in compliance with applicable data protection regulations.',
    id: 'Ini adalah alat pelacakan rekrutmen khusus untuk pengguna yang berwenang. Semua data disimpan dengan aman. Dengan menerima, Anda setuju untuk menggunakan sistem ini secara bertanggung jawab dan sesuai dengan peraturan perlindungan data yang berlaku.'
  },
  
  // Common actions
  'action.save': { en: 'Save', id: 'Simpan' },
  'action.cancel': { en: 'Cancel', id: 'Batal' },
  'action.delete': { en: 'Delete', id: 'Hapus' },
  'action.edit': { en: 'Edit', id: 'Ubah' },
  'action.create': { en: 'Create', id: 'Buat' },
  'action.confirm': { en: 'Confirm', id: 'Konfirmasi' },
  
  // Toast messages
  'toast.success': { en: 'Success', id: 'Berhasil' },
  'toast.error': { en: 'Error', id: 'Kesalahan' },
  'toast.info': { en: 'Info', id: 'Info' },
  
  // Sync states
  'sync.local': { en: 'Autosaved in this browser', id: 'Disimpan otomatis di browser ini' },
  'sync.connected': { en: 'Connected', id: 'Terhubung' },
  'sync.syncing': { en: 'Syncing...', id: 'Menyinkronkan...' },
  'sync.error': { en: 'Sync error', id: 'Kesalahan sinkronisasi' },
  
  // Theme preferences
  'theme.system': { en: 'System', id: 'Sistem' },
  'theme.day': { en: 'Light', id: 'Terang' },
  'theme.night': { en: 'Dark', id: 'Gelap' },
};

class I18nEngine {
  private currentLocale: Locale = 'id';
  private translations: TranslationMap = { ...CORE_TRANSLATIONS };
  
  setLocale(locale: Locale): void {
    this.currentLocale = locale;
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = locale;
    }
  }
  
  getLocale(): Locale {
    return this.currentLocale;
  }
  
  t(key: string, params?: Record<string, string | number>): string {
    const translation = this.translations[key];
    if (!translation) {
      console.warn(`Missing translation key: ${key}`);
      return key;
    }
    
    let text = translation[this.currentLocale] || translation.en;
    
    // Replace placeholders like {name}
    if (params) {
      for (const [placeholder, value] of Object.entries(params)) {
        text = text.replace(new RegExp(`\\{${placeholder}\\}`, 'g'), String(value));
      }
    }
    
    return text;
  }
  
  addTranslations(translations: TranslationMap): void {
    this.translations = { ...this.translations, ...translations };
  }
  
  // Load persisted locale preference
  loadPersistedLocale(): Locale {
    try {
      const raw = localStorage.getItem('talentledger.locale');
      if (raw === 'en' || raw === 'id') {
        this.currentLocale = raw;
        if (typeof document !== 'undefined' && document.documentElement) {
          document.documentElement.lang = raw;
        }
        return raw;
      }
    } catch {
      // Ignore
    }
    // Default to Indonesian
    this.currentLocale = 'id';
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = 'id';
    }
    return 'id';
  }
  
  // Persist locale preference
  persistLocale(locale: Locale): void {
    localStorage.setItem('talentledger.locale', locale);
  }
}

// Singleton instance
export const i18n = new I18nEngine();

// React hook helper
export function useTranslation() {
  return {
    t: i18n.t.bind(i18n),
    locale: i18n.getLocale(),
    setLocale: i18n.setLocale.bind(i18n),
  };
}
