import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { dbManager } from '../database/db';
import { settingsRepository } from '../repositories/settingsRepository';
import { SelahLogo } from '../components/SelahLogo';
import type { AppPreferences, ThemeMode } from '../types/domain';

interface DatabaseContextValue {
  ready: boolean;
  error: string | null;
  preferences: AppPreferences;
  setThemePreference: (theme: ThemeMode) => Promise<void>;
  setDefaultTranslationPreference: (code: string) => Promise<void>;
  refreshPreferences: () => Promise<void>;
  retryInit: () => void;
}

const DEFAULT_PREFS: AppPreferences = {
  theme: 'light',
  defaultTranslation: 'WEB',
};

const DatabaseContext = createContext<DatabaseContextValue>({
  ready: false,
  error: null,
  preferences: DEFAULT_PREFS,
  setThemePreference: async () => {},
  setDefaultTranslationPreference: async () => {},
  refreshPreferences: async () => {},
  retryInit: () => {},
});

function applyThemeToDocument(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else if (theme === 'light') {
    root.classList.remove('dark');
  } else {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.toggle('dark', prefersDark);
  }
}

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFS);
  const [attempt, setAttempt] = useState(0);

  const initialize = useCallback(async () => {
    setError(null);
    setReady(false);
    try {
      await dbManager.getDriver();
      const prefs = await settingsRepository.getPreferences();
      setPreferences(prefs);
      applyThemeToDocument(prefs.theme);
      setReady(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to initialize local SQLite database.';
      setError(message);
    }
  }, []);

  useEffect(() => {
    void initialize();
  }, [initialize, attempt]);

  useEffect(() => {
    if (preferences.theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeToDocument('system');
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [preferences.theme]);

  const setThemePreference = useCallback(async (theme: ThemeMode) => {
    await settingsRepository.setTheme(theme);
    setPreferences((prev) => ({ ...prev, theme }));
    applyThemeToDocument(theme);
  }, []);

  const setDefaultTranslationPreference = useCallback(async (code: string) => {
    await settingsRepository.setDefaultTranslation(code);
    setPreferences((prev) => ({ ...prev, defaultTranslation: code }));
  }, []);

  const refreshPreferences = useCallback(async () => {
    const prefs = await settingsRepository.getPreferences();
    setPreferences(prefs);
    applyThemeToDocument(prefs.theme);
  }, []);

  const retryInit = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  if (!ready && !error) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 bg-[var(--selah-canvas)] text-[var(--selah-ink)]">
        <div className="max-w-sm w-full text-center space-y-3 flex flex-col items-center">
          <SelahLogo className="w-14 h-14 rounded-2xl shadow-sm" />
          <h1 className="font-serif-journal text-3xl font-medium tracking-tight">Selah</h1>
          <p className="text-sm text-[var(--selah-ink-secondary)]">
            Opening your local journal...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 bg-[var(--selah-canvas)] text-[var(--selah-ink)]">
        <div className="max-w-md w-full rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-6 space-y-4">
          <h1 className="font-serif-journal text-2xl font-medium">Database Initialization Failed</h1>
          <p className="text-sm text-[var(--selah-ink-secondary)] leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={retryInit}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <DatabaseContext.Provider
      value={{
        ready,
        error,
        preferences,
        setThemePreference,
        setDefaultTranslationPreference,
        refreshPreferences,
        retryInit,
      }}
    >
      {children}
    </DatabaseContext.Provider>
  );
}

export function useDatabaseContext(): DatabaseContextValue {
  return useContext(DatabaseContext);
}
