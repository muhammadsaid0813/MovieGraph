import { ArrowRight, CheckCircle2, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LanguageToggle } from '../components/LanguageToggle';
import { StarRatingInput } from '../components/StarRatingInput';
import { useMovieGraph } from '../context/MovieGraphContext';
import { translateGenre } from '../i18n/translations';
import { searchMovies } from '../lib/api';
import type { MovieSummary } from '../types/moviegraph';

const MIN_RATINGS_REQUIRED = 5;

export function OnboardingPage() {
  const navigate = useNavigate();
  const {
    lang,
    t,
    datasetStats,
    userRatings,
    ratingsMap,
    rateMovie,
    deleteRating,
    openMovieDetail,
  } = useMovieGraph();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genre, setGenre] = useState('All');
  const [sort, setSort] = useState<'popular' | 'rating' | 'title'>('popular');
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    searchMovies({
      q: debouncedQuery,
      genre,
      sort,
      limit: 24,
      offset: 0,
    })
      .then((res) => {
        if (cancelled) return;
        setMovies(res.items);
        setTotalMatches(res.total);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, genre, sort]);

  const ratedCount = userRatings.length;
  const progressPct = Math.min(100, Math.round((ratedCount / MIN_RATINGS_REQUIRED) * 100));
  const readyForRecs = ratedCount >= MIN_RATINGS_REQUIRED;

  const genres = ['All', ...(datasetStats?.genres.map((g) => g.genre) ?? [])];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-10 lg:px-10 space-y-8">
      {/* Header & Progress */}
      <section className="flex flex-col gap-6 border-b border-white/10 pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <LanguageToggle />
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl text-balance">
            {t.onboarding.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-300">{t.onboarding.subtitle}</p>
        </div>

        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#0E1320] p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-200">
              {readyForRecs ? t.onboarding.readyTitle : t.onboarding.minTitle}
            </span>
            <span className="font-mono font-semibold tabular-nums text-violet-300">
              {t.onboarding.ratedCounter(ratedCount, MIN_RATINGS_REQUIRED)}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all duration-300 ${
                readyForRecs ? 'bg-cyan-400' : 'bg-violet-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-400">
              {readyForRecs
                ? t.onboarding.readyHint
                : t.onboarding.needMoreHint(MIN_RATINGS_REQUIRED - ratedCount)}
            </span>

            <button
              type="button"
              disabled={!readyForRecs}
              onClick={() => navigate('/recommendations')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{t.onboarding.generateBtn}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Search & Rate Catalog */}
        <div className="lg:col-span-8 space-y-5">
          {/* Search & Filters */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.onboarding.searchPlaceholder}
                className="h-11 w-full rounded-lg border border-white/15 bg-[#0E1320] pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              aria-label={t.onboarding.allGenres}
              className="h-11 rounded-lg border border-white/15 bg-[#0E1320] px-3 text-sm text-slate-200 focus:border-violet-500 focus:outline-none"
            >
              {genres.map((g) => (
                <option key={g} value={g}>
                  {g === 'All' ? t.onboarding.allGenres : translateGenre(g, lang)}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as 'popular' | 'rating' | 'title')}
              className="h-11 rounded-lg border border-white/15 bg-[#0E1320] px-3 text-sm text-slate-200 focus:border-violet-500 focus:outline-none"
            >
              <option value="popular">{t.onboarding.sortPopular}</option>
              <option value="rating">{t.onboarding.sortRating}</option>
              <option value="title">{t.onboarding.sortTitle}</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono tabular-nums">
              {t.onboarding.showingCount(movies.length, totalMatches.toLocaleString())}
            </span>
            <span>{t.onboarding.halfStarHint}</span>
          </div>

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 rounded-xl border border-white/10 bg-[#0E1320] animate-pulse"
                />
              ))}
            </div>
          ) : movies.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0E1320] p-10 text-center text-sm text-slate-400">
              {t.onboarding.noMatches}
            </div>
          ) : (
            <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0E1320]">
              {movies.map((m) => {
                const currentRating = ratingsMap.get(m.movieId) ?? null;
                return (
                  <div
                    key={m.movieId}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openMovieDetail(m.movieId)}
                        className="text-left font-display text-base font-semibold text-slate-100 hover:text-violet-300 transition-colors"
                      >
                        {m.title}
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span>{m.genres.map((g) => translateGenre(g, lang)).join(' · ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {t.onboarding.avgSuffix(m.avgRating.toFixed(2), m.ratingCount)}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      <StarRatingInput
                        value={currentRating}
                        onChange={(val) => void rateMovie(m.movieId, val, m.cleanTitle)}
                        onClear={
                          currentRating !== null ? () => void deleteRating(m.movieId) : undefined
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Saved Taste Profile Summary */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-xl border border-white/10 bg-[#0E1320] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  {t.onboarding.savedTitle}
                </h2>
                <p className="text-xs text-slate-400">{t.onboarding.savedSub}</p>
              </div>
              {readyForRecs && (
                <CheckCircle2 className="h-5 w-5 text-cyan-400 shrink-0" />
              )}
            </div>

            {userRatings.length === 0 ? (
              <p className="py-6 text-center text-xs leading-relaxed text-slate-400">
                {t.onboarding.savedEmpty}
              </p>
            ) : (
              <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {userRatings.map((r) => (
                  <div
                    key={r.movieId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#13192B] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openMovieDetail(r.movieId)}
                        className="truncate block max-w-full text-left text-xs font-semibold text-slate-100 hover:text-violet-300"
                      >
                        {r.title}
                      </button>
                      <div className="text-[11px] text-slate-400 truncate">
                        {r.genres
                          .slice(0, 2)
                          .map((g) => translateGenre(g, lang))
                          .join(' · ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-xs font-semibold tabular-nums text-amber-300">
                        {r.rating.toFixed(1)}★
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteRating(r.movieId)}
                        aria-label={`${t.common.removeRating} ${r.title}`}
                        className="text-slate-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={!readyForRecs}
              onClick={() => navigate('/recommendations')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 transition-colors"
            >
              <span>{t.onboarding.viewRecsBtn}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
