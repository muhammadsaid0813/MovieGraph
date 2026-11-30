import { ArrowRight, Compass, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LanguageToggle } from '../components/LanguageToggle';
import { MovieCard } from '../components/MovieCard';
import { useMovieGraph } from '../context/MovieGraphContext';
import { formatRecommendationExplanation, translateGenre } from '../i18n/translations';
import {
  fetchRecentlyExplored,
  fetchRecommendations,
  fetchTrendingMovies,
} from '../lib/api';
import type { MovieSummary, RecommendationItem } from '../types/moviegraph';

export function DiscoveryPage() {
  const {
    lang,
    t,
    profileId,
    datasetStats,
    userRatings,
    ratingsMap,
    openMovieDetail,
  } = useMovieGraph();

  const [trending, setTrending] = useState<MovieSummary[]>([]);
  const [recent, setRecent] = useState<MovieSummary[]>([]);
  const [personalRecs, setPersonalRecs] = useState<RecommendationItem[]>([]);
  const [activeGenre, setActiveGenre] = useState<string>('All');
  const [loadingTrending, setLoadingTrending] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadingTrending(true);
    fetchTrendingMovies(8, activeGenre)
      .then((res) => {
        if (!cancelled) setTrending(res.items);
      })
      .finally(() => {
        if (!cancelled) setLoadingTrending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeGenre]);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetchRecentlyExplored(profileId)
      .then((res) => {
        if (!cancelled) setRecent(res.items);
      })
      .catch(() => {});

    if (userRatings.length >= 5) {
      fetchRecommendations(profileId, { limit: 4 })
        .then((res) => {
          if (!cancelled) setPersonalRecs(res.recommendations);
        })
        .catch(() => {});
    } else {
      setPersonalRecs([]);
    }

    return () => {
      cancelled = true;
    };
  }, [profileId, userRatings.length]);

  const topGenres = ['All', ...(datasetStats?.genres.slice(0, 7).map((g) => g.genre) ?? [])];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-10 lg:px-10 space-y-14">
      {/* Hero Section */}
      <section className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col justify-center lg:col-span-7 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs font-medium tracking-wide text-cyan-300">
              {t.discover.kickerPrefix} · {datasetStats?.datasetName ?? 'MovieLens Dataset'}
            </p>
            <LanguageToggle />
          </div>

          <h1 className="font-display text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08] text-balance">
            {t.discover.heroTitle}
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            {t.discover.heroSubtitle}
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              to="/universe"
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="h-4 w-4" />
              <span>{t.discover.primaryCta}</span>
            </Link>

            <Link
              to="/onboarding"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0E1320] px-5 py-3 text-sm font-semibold text-slate-100 hover:border-white/30 hover:bg-[#141B2D] transition-colors whitespace-nowrap shrink-0"
            >
              <span>
                {userRatings.length >= 5
                  ? t.discover.secondaryCtaUpdate(userRatings.length)
                  : t.discover.secondaryCtaBuild}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </motion.div>

        {/* Abstract Similarity Graph Graphic (no fake posters) */}
        <div className="lg:col-span-5 flex items-center">
          <div className="relative w-full h-full min-h-[280px] rounded-xl border border-white/10 bg-[#0B0F1B] p-6 flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t.discover.topologyTitle}</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {t.discover.sparseMatrix} ·{' '}
                {datasetStats ? `${(datasetStats.sparsity * 100).toFixed(2)}%` : '—'}{' '}
                {t.discover.sparsityWord}
              </span>
            </div>

            <svg
              viewBox="0 0 420 220"
              className="my-3 w-full h-44"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="heroNodeGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#0B0F1B" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="210" cy="110" r="95" fill="url(#heroNodeGlow)" />

              <g strokeOpacity="0.45" strokeWidth="1.2">
                <line x1="210" y1="110" x2="115" y2="62" stroke="#22D3EE" />
                <line x1="210" y1="110" x2="310" y2="58" stroke="#22D3EE" />
                <line x1="210" y1="110" x2="128" y2="165" stroke="#8B5CF6" />
                <line x1="210" y1="110" x2="315" y2="158" stroke="#F59E0B" />
                <line x1="115" y1="62" x2="54" y2="114" stroke="#334155" />
                <line x1="115" y1="62" x2="180" y2="30" stroke="#334155" />
                <line x1="310" y1="58" x2="372" y2="108" stroke="#334155" />
                <line x1="315" y1="158" x2="235" y2="190" stroke="#334155" />
                <line x1="128" y1="165" x2="235" y2="190" stroke="#334155" />
              </g>

              <circle cx="210" cy="110" r="56" fill="none" stroke="#1E293B" strokeDasharray="3 4" />
              <circle cx="210" cy="110" r="96" fill="none" stroke="#1E293B" strokeDasharray="2 5" />

              <circle cx="54" cy="114" r="5" fill="#F97316" />
              <circle cx="180" cy="30" r="4.5" fill="#06B6D4" />
              <circle cx="372" cy="108" r="5" fill="#EC4899" />
              <circle cx="235" cy="190" r="5" fill="#14B8A6" />

              <circle cx="115" cy="62" r="8" fill="#06B6D4" />
              <circle cx="310" cy="58" r="7.5" fill="#8B5CF6" />
              <circle cx="128" cy="165" r="7.5" fill="#A855F7" />
              <circle cx="315" cy="158" r="8.5" fill="#F59E0B" />

              <circle cx="210" cy="110" r="14" fill="#22D3EE" fillOpacity="0.22" />
              <circle cx="210" cy="110" r="8" fill="#22D3EE" />
            </svg>

            <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
              <span>{t.discover.topologyCaption}</span>
              <Link to="/model-lab" className="text-violet-300 hover:text-violet-200 font-medium">
                {t.discover.inspectLabLink}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Live 4-Column Dataset Overview Strip */}
      <section aria-label="Dataset statistics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#0E1320] p-5">
          <div className="text-xs text-slate-400">{t.discover.kpiMovies}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            {datasetStats ? datasetStats.totalMovies.toLocaleString() : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">{t.discover.kpiMoviesSub}</div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1320] p-5">
          <div className="text-xs text-slate-400">{t.discover.kpiRatings}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            {datasetStats ? datasetStats.totalRatings.toLocaleString() : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {t.discover.kpiRatingsSub(datasetStats ? datasetStats.avgRating.toFixed(2) : '—')}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1320] p-5">
          <div className="text-xs text-slate-400">{t.discover.kpiUsers}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            {datasetStats ? datasetStats.totalUsers.toLocaleString() : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {t.discover.kpiUsersSub(datasetStats ? datasetStats.medianRatingsPerUser : '—')}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1320] p-5">
          <div className="text-xs text-slate-400">{t.discover.kpiGenres}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            {datasetStats ? datasetStats.totalGenres : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {datasetStats?.isDemo ? t.discover.kpiDemo : t.discover.kpiVerified}
          </div>
        </div>
      </section>

      {/* Personalized Recommendations Preview (if >= 5 ratings) */}
      {personalRecs.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50">
                {t.discover.recsTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {t.discover.recsSub(userRatings.length)}
              </p>
            </div>
            <Link
              to="/recommendations"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-300 hover:text-violet-200 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              <span>{t.discover.viewAllRecs}</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {personalRecs.map((rec) => (
              <MovieCard
                key={rec.movieId}
                movie={rec}
                estimatedRating={rec.estimatedRating}
                similarityScore={rec.similarityScore}
                subtitleNote={formatRecommendationExplanation(rec, lang)}
                onInspect={openMovieDetail}
              />
            ))}
          </div>
        </section>
      )}

      {/* Trending / Popular Movies */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50">
              {t.discover.trendingTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{t.discover.trendingSub}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0E1320] p-1 border border-white/10">
            {topGenres.map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setActiveGenre(genre)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeGenre === genre
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {translateGenre(genre, lang)}
              </button>
            ))}
          </div>
        </div>

        {loadingTrending ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-60 rounded-xl border border-white/10 bg-[#0E1320] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {trending.map((movie) => (
              <MovieCard
                key={movie.movieId}
                movie={movie}
                userRating={ratingsMap.get(movie.movieId) ?? null}
                onInspect={openMovieDetail}
              />
            ))}
          </div>
        )}
      </section>

      {/* Recently Explored Movies */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50">
              {t.discover.recentTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{t.discover.recentSub}</p>
          </div>
        </div>

        {recent.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#0E1320] p-8 text-center">
            <p className="text-sm text-slate-300">{t.discover.recentEmpty}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recent.slice(0, 4).map((movie) => (
              <MovieCard
                key={movie.movieId}
                movie={movie}
                userRating={ratingsMap.get(movie.movieId) ?? null}
                onInspect={openMovieDetail}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
