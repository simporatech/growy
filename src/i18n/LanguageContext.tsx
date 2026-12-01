import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Locale, useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { detectUserEnvironment } from '../utils/localeDetection';
import { en, TranslationKey } from './locales/en';
import { es } from './locales/es';

export type { Locale };

interface LanguageContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: TranslationKey) => string;
}

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = {
  en,
  es,
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { user, updateUserPreferences } = useAuth();
  const [locale, setLocaleState] = useState<Locale>(() => detectUserEnvironment().language);

  const syncedLocaleRef = useRef<string | null>(null);

  const syncLocaleToSupabase = useCallback((next: Locale) => {
    if (!isSupabaseConfigured || !supabase) return;
    void supabase.auth.updateUser({ data: { locale: next } }).catch(() => {});
    void Promise.resolve(supabase.rpc('set_user_locale', { p_locale: next })).catch(() => {});
  }, []);

  // Hydrate from active user's JSON preferences, or fall back to browser locale when signed out
  useEffect(() => {
    if (user?.preferences.language) {
      setLocaleState(user.preferences.language);
      const key = `${user.id}:${user.preferences.language}`;
      if (syncedLocaleRef.current !== key) {
        syncedLocaleRef.current = key;
        syncLocaleToSupabase(user.preferences.language);
      }
    } else {
      syncedLocaleRef.current = null;
      setLocaleState(detectUserEnvironment().language);
    }
  }, [user?.id, user?.preferences.language, syncLocaleToSupabase]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      if (user) {
        updateUserPreferences({ language: next });
        syncedLocaleRef.current = `${user.id}:${next}`;
        syncLocaleToSupabase(next);
      }
    },
    [user, updateUserPreferences, syncLocaleToSupabase]
  );

  const t = useCallback(
    (key: TranslationKey): string => {
      return DICTIONARIES[locale][key] ?? en[key] ?? key;
    },
    [locale]
  );

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
