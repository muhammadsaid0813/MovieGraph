import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import {
  ensureGuestProfileId,
  fetchDatasetStats,
  fetchUserRatings,
  recordMovieExplored,
  removeUserRating,
  saveUserRatings,
} from '../lib/api';
import type { DatasetStats, UserRatedMovie } from '../types/moviegraph';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

const LANG_STORAGE_KEY = 'moviegraph_language';

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ru' || saved === 'en') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'en';
}

interface MovieGraphContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (typeof TRANSLATIONS)[Language];
  profileId: string | null;
  userRatings: UserRatedMovie[];
  ratingsMap: Map<number, number>;
  datasetStats: DatasetStats | null;
  loadingInitial: boolean;
  selectedMovieId: number | null;
  openMovieDetail: (movieId: number) => void;
  closeMovieDetail: () => void;
  rateMovie: (movieId: number, rating: number, title?: string) => Promise<void>;
  deleteRating: (movieId: number) => Promise<void>;
  refreshAll: () => Promise<void>;
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
}

const MovieGraphContext = createContext<MovieGraphContextValue | null>(null);

export function MovieGraphProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(getInitialLanguage);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [userRatings, setUserRatings] = useState<UserRatedMovie[]>([]);
  const [datasetStats, setDatasetStats] = useState<DatasetStats | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const t = TRANSLATIONS[lang];

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      }, 3600);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    try {
      const [pid, stats] = await Promise.all([
        ensureGuestProfileId(),
        fetchDatasetStats(),
      ]);
      setProfileId(pid);
      setDatasetStats(stats);
      const ratingRes = await fetchUserRatings(pid);
      setUserRatings(ratingRes.ratings);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : TRANSLATIONS[getInitialLanguage()].toasts.connectError,
        'error'
      );
    } finally {
      setLoadingInitial(false);
    }
  }, [notify]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const ratingsMap = React.useMemo(() => {
    const map = new Map<number, number>();
    for (const r of userRatings) {
      map.set(r.movieId, r.rating);
    }
    return map;
  }, [userRatings]);

  const openMovieDetail = useCallback(
    (movieId: number) => {
      setSelectedMovieId(movieId);
      if (profileId) {
        void recordMovieExplored(profileId, movieId).catch(() => {});
      }
    },
    [profileId]
  );

  const closeMovieDetail = useCallback(() => {
    setSelectedMovieId(null);
  }, []);

  const rateMovie = useCallback(
    async (movieId: number, rating: number, title?: string) => {
      const pid = profileId ?? (await ensureGuestProfileId());
      if (!profileId) setProfileId(pid);

      await saveUserRatings(pid, [{ movieId, rating }]);
      const updated = await fetchUserRatings(pid);
      setUserRatings(updated.ratings);
      notify(t.toasts.rated(title, rating.toFixed(1)), 'success');
    },
    [profileId, notify, t]
  );

  const deleteRating = useCallback(
    async (movieId: number) => {
      if (!profileId) return;
      await removeUserRating(profileId, movieId);
      const updated = await fetchUserRatings(profileId);
      setUserRatings(updated.ratings);
      notify(t.toasts.removed, 'info');
    },
    [profileId, notify, t]
  );

  return (
    <MovieGraphContext.Provider
      value={{
        lang,
        setLang,
        t,
        profileId,
        userRatings,
        ratingsMap,
        datasetStats,
        loadingInitial,
        selectedMovieId,
        openMovieDetail,
        closeMovieDetail,
        rateMovie,
        deleteRating,
        refreshAll,
        notify,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </MovieGraphContext.Provider>
  );
}

export function useMovieGraph(): MovieGraphContextValue {
  const ctx = useContext(MovieGraphContext);
  if (!ctx) {
    throw new Error('useMovieGraph must be used within MovieGraphProvider');
  }
  return ctx;
}
