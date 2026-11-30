import { Compass, Info, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LanguageToggle } from '../components/LanguageToggle';
import { useMovieGraph } from '../context/MovieGraphContext';
import { formatRecommendationExplanation, translateGenre } from '../i18n/translations';
import { fetchRecommendations } from '../lib/api';
import { getGenreHex } from '../lib/genres';
import type { RecommendationsResponse } from '../types/moviegraph';

export function RecommendationsPage() {
  const navigate = useNavigate();
  const {
    lang,
    t,
    profileId,
    datasetStats,
    userRatings,
    openMovieDetail,
  } = useMovieGraph();

  const [genre, setGenre] = useState('All');
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState<'predicted' | 'similarity'>('predicted');
  const [data, setData] = useState<RecommendationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchRecommendations(profileId, {
      genre,
      minRating,
      sortBy,
      limit: 10,
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load recommendations.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [profileId, genre, minRating, sortBy, userRatings.length]);

  const genres = ['All', ...(datasetStats?.genres.map((g) => g.genre) ?? [])];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-10 lg:px-10 space-y-8">
      {/* Header */}
      <section className="flex flex-col gap-5 border-b border-white/10 pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3 max-w-2xl">
          <LanguageToggle />
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl text-balance">
            {t.recommendations.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-300">{t.recommendations.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/onboarding"
            className="rounded-lg border border-white/15 bg-[#0E1320] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#151C2E] transition-colors whitespace-nowrap"
          >
            {t.recommendations.editRatings(userRatings.length)}
          </Link>
          <Link
            to="/universe"
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
          >
            <Compass className="h-4 w-4" />
            <span>{t.recommendations.viewUniverse}</span>
          </Link>
        </div>
      </section>

      {/* Cold-start notice if < 5 ratings */}
      {data?.requiresMoreRatings && (
        <div className="flex flex-col gap-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 text-amber-300 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-amber-100">
                {t.recommendations.fallbackTitle(data.ratedCount)}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-amber-200/85">
                {t.recommendations.fallbackDesc}
              </p>
            </div>
          </div>
          <Link
            to="/onboarding"
            className="inline-flex items-center justify-center rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            {t.recommendations.rateMoreBtn(Math.max(1, 5 - data.ratedCount))}
          </Link>
        </div>
      )}

      {/* Filter & Sort Controls */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0E1320] p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <SlidersHorizontal className="h-4 w-4 text-violet-400" />
            <span>{t.recommendations.genreLabel}</span>
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#07090F] px-3 py-1.5 text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              {genres.map((g) => (
                <option key={g} value={g}>
                  {translateGenre(g, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <span>{t.recommendations.minEstLabel}</span>
            <input
              type="range"
              min={0}
              max={4.5}
              step={0.5}
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="w-28 accent-violet-500"
            />
            <span className="font-mono tabular-nums text-amber-300 min-w-[3rem]">
              {minRating > 0 ? `${minRating.toFixed(1)}★` : t.recommendations.any}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#07090F] p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setSortBy('predicted')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sortBy === 'predicted'
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t.recommendations.sortPredicted}
          </button>
          <button
            type="button"
            onClick={() => setSortBy('similarity')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sortBy === 'similarity'
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t.recommendations.sortSimilarity}
          </button>
        </div>
      </section>

      {/* Recommendations List */}
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-48 rounded-xl border border-white/10 bg-[#0E1320] animate-pulse"
            />
          ))}
        </div>
      ) : !data || data.recommendations.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#0E1320] p-12 text-center space-y-3">
          <p className="text-sm text-slate-300">{t.recommendations.emptyFiltered}</p>
          <button
            type="button"
            onClick={() => {
              setGenre('All');
              setMinRating(0);
            }}
            className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            {t.recommendations.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {data.recommendations.map((rec, index) => {
            const accent = getGenreHex(rec.genres[0] ?? 'Drama');
            return (
              <article
                key={rec.movieId}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0E1320] p-6 hover:border-white/20 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span
                          className="inline-block h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: accent }}
                        />
                        <span className="font-mono tabular-nums">
                          #{index + 1} ·{' '}
                          {rec.isFallback ? t.recommendations.baselineTag : t.recommendations.cfTag}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openMovieDetail(rec.movieId)}
                        className="mt-1.5 text-left font-display text-xl font-bold text-slate-50 hover:text-violet-300 transition-colors"
                      >
                        {rec.title}
                      </button>

                      <p className="mt-1 text-xs text-slate-400">
                        {rec.genres.map((g) => translateGenre(g, lang)).join(' · ')} ·{' '}
                        {t.recommendations.datasetAvgLine(
                          rec.avgRating.toFixed(2),
                          rec.ratingCount
                        )}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-400">{t.recommendations.estLabel}</div>
                      <div className="font-mono text-2xl font-bold tabular-nums text-amber-300">
                        {rec.estimatedRating.toFixed(2)}
                        <span className="text-xs font-normal text-slate-400"> / 5</span>
                      </div>
                      {!rec.isFallback && (
                        <div className="font-mono text-xs tabular-nums text-cyan-300">
                          {t.recommendations.simLabel((rec.similarityScore * 100).toFixed(0))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Model-generated explanation */}
                  <p className="text-sm leading-relaxed text-slate-200">
                    {formatRecommendationExplanation(rec, lang)}
                  </p>

                  {/* Contributing rated movies */}
                  {rec.contributingMovies.length > 0 && (
                    <div className="border-t border-white/10 pt-3">
                      <div className="text-xs font-medium text-slate-400 mb-2">
                        {t.recommendations.influencedBy}
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {rec.contributingMovies.map((driver) => (
                          <button
                            key={driver.movieId}
                            type="button"
                            onClick={() => openMovieDetail(driver.movieId)}
                            className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-[#13192B] px-3 py-1.5 text-left text-xs hover:border-violet-500/40 transition-colors"
                          >
                            <span className="truncate text-slate-200">{driver.title}</span>
                            <span className="font-mono tabular-nums text-cyan-300 shrink-0">
                              {driver.userRating.toFixed(1)}★ · cos {driver.rawCosine.toFixed(2)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs">
                  <button
                    type="button"
                    onClick={() => openMovieDetail(rec.movieId)}
                    className="inline-flex items-center gap-1.5 font-semibold text-violet-300 hover:text-violet-200"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t.recommendations.inspectDetails}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate(`/universe?movie=${rec.movieId}`)}
                    className="inline-flex items-center gap-1.5 font-medium text-cyan-300 hover:text-cyan-200"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span>{t.recommendations.explore3D}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
