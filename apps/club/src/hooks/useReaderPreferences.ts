import { useState, useEffect } from 'react';
import type { ReaderPreferences } from '../types';

const STORAGE_PREFS_KEY = 'newmaybe_club_reader_prefs';

export const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  theme: 'paper',
  font: 'song',
  fontSize: 'md',
  lineHeight: 'normal',
};

export function useReaderPreferences() {
  const [preferences, setPreferences] = useState<ReaderPreferences>(() => {
    if (typeof window === 'undefined') return DEFAULT_READER_PREFERENCES;
    try {
      const saved = localStorage.getItem(STORAGE_PREFS_KEY);
      if (saved) return JSON.parse(saved) as ReaderPreferences;
    } catch {
      /* ignore */
    }
    return DEFAULT_READER_PREFERENCES;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(preferences));
    } catch {
      /* ignore */
    }
  }, [preferences]);

  const resetPreferences = () => setPreferences(DEFAULT_READER_PREFERENCES);

  return { preferences, setPreferences, resetPreferences };
}
