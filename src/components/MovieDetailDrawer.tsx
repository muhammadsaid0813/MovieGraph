import { Compass, ExternalLink, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMovieGraph } from '../context/MovieGraphContext';
import { translateGenre } from '../i18n/translations';
import { fetchMovieDetail, fetchPredictionBreakdown } from '../lib/api';
import type { MovieDetail, PredictionBreakdown } from '../types/moviegraph';
import { StarRatingInput } from './StarRatingInput';

export function MovieDetailDrawer() {
  const {
    lang,
    t,
    selectedMovieId,
    closeMovieDetail,
    openMovieDetail,
    profileId,
    ratingsMap,
    rateMovie,
    deleteRating,
  } = useMovieGraph();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<MovieDetail | null>(null);
  const [prediction, setPrediction] = useState<PredictionBreakdown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedMovieId) {
      setDetail(null);
      setPrediction(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      fetchMovieDetail(selectedMovieId),
      profileId
        ? fetchPredictionBreakdown(profileId, selectedMovieId).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([movieRes, predRes]) => {
        if (cancelled) return;
        setDetail(movieRes);
        setPrediction(predRes);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : t.drawer.loadError);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMovieId, profileId, ratingsMap, t.drawer.loadError]);

  if (!selectedMovieId) return null;

  const userRating = ratingsMap.get(selectedMovieId) ?? null;

  const fallbackMsg = prediction
    ? prediction.userRatingsCount === 0
      ? t.drawer.fallbackNoRatings
      : t.drawer.fallbackNoOverlap
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-label={t.drawer.dialogLabel}
      onClick={closeMovieDetail}
    >
      <aside
        className="relative flex h-full w-full max-w-xl flex-col border-l border-white/10 bg-[#0B0E17] text-slate-100 shadow-2xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#0B0E17]/95 px-6 py-4">
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {t.drawer.recordPrefix} · #{selectedMovieId}
          </span>
          <button
            type="button"
            onClick={closeMovieDetail}
            aria-label={t.drawer.close}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 px-6 py-6 space-y-6">
          {loading && !detail && (
            <div className="space-y-4 animate-pulse">
              <div className="h-7 w-3/4 rounded bg-white/10" />
              <div className="h-4 w-1/2 rounded bg-white/5" />
              <div className="h-28 w-full rounded-lg bg-white/5" />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
              {error}
            </div>
          )}

          {detail && (
            <>
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50 text-balance">
                  {detail.cleanTitle}
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  {detail.year ? `${detail.year} · ` : ''}
                  {detail.genres.map((g) => translateGenre(g, lang)).join(' · ')}
                </p>

                {detail.tags.length > 0 && (
                  <p className="mt-2 text-xs text-slate-400">
                    {t.drawer.communityTags} {detail.tags.join(' · ')}
                  </p>
                )}
              </div>

              {/* Dataset Statistics Strip */}
              <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-4">
                <div>
                  <div className="text-xs text-slate-400">{t.drawer.datasetAvg}</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-100">
                    {detail.avgRating.toFixed(2)} / 5
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.drawer.totalRatings}</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-100">
                    {detail.ratingCount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.drawer.bayesianScore}</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-cyan-300">
                    {detail.bayesianScore.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Interactive Rating Control */}
              <div className="rounded-xl border border-white/10 bg-[#111625] p-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      {t.drawer.yourTasteRating}
                    </h3>
                    <p className="text-xs text-slate-400">{t.drawer.savedImmediate}</p>
                  </div>
                  <StarRatingInput
                    value={userRating}
                    onChange={(val) => void rateMovie(detail.movieId, val, detail.cleanTitle)}
                    onClear={
                      userRating !== null ? () => void deleteRating(detail.movieId) : undefined
                    }
                  />
                </div>
              </div>

              {/* Collaborative Prediction Explanation */}
              {prediction && (
                <div className="rounded-xl border border-white/10 bg-[#111625] p-4 space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-sm font-semibold text-slate-100">
                      {prediction.isFallback ? t.drawer.baselineEstimate : t.drawer.cfEstimate}
                    </h3>
                    <span className="font-mono text-lg font-bold tabular-nums text-amber-300">
                      {prediction.estimatedRating.toFixed(2)} / 5.00
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">
                    {prediction.isFallback
                      ? fallbackMsg
                      : t.drawer.cfSummary(
                          prediction.userMeanRating.toFixed(2),
                          prediction.neighborsUsed.length
                        )}
                  </p>

                  {prediction.neighborsUsed.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <div className="text-xs font-medium text-slate-400">
                        {t.drawer.influentialMovies}
                      </div>
                      <div className="space-y-1.5">
                        {prediction.neighborsUsed.slice(0, 5).map((n) => (
                          <div
                            key={n.movieId}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => openMovieDetail(n.movieId)}
                              className="truncate text-left text-slate-200 hover:text-violet-300 transition-colors"
                            >
                              {n.title}
                            </button>
                            <span className="font-mono tabular-nums text-slate-400 shrink-0">
                              {n.userRating.toFixed(1)}★ · cos {n.rawCosine.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Similar Movies List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-100">
                    {t.drawer.similarMovies}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      closeMovieDetail();
                      navigate(`/universe?movie=${detail.movieId}`);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span>{t.drawer.centerIn3D}</span>
                  </button>
                </div>

                {detail.similarMovies.length === 0 ? (
                  <p className="text-xs text-slate-400">{t.drawer.noNeighbors}</p>
                ) : (
                  <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0E1320]">
                    {detail.similarMovies.slice(0, 8).map((sim) => (
                      <button
                        key={sim.movieId}
                        type="button"
                        onClick={() => openMovieDetail(sim.movieId)}
                        className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-white/5 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-100">
                            {sim.title}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400 truncate">
                            {sim.genres
                              .slice(0, 3)
                              .map((g) => translateGenre(g, lang))
                              .join(' · ')}{' '}
                            · {t.drawer.sharedRaters(sim.coRatedCount)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-xs font-semibold tabular-nums text-cyan-300">
                            cos {sim.rawCosine.toFixed(3)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            {sim.avgRating.toFixed(2)}★
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    closeMovieDetail();
                    navigate(`/universe?movie=${detail.movieId}`);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  <Compass className="h-4 w-4" />
                  <span>{t.drawer.explore3DBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeMovieDetail();
                    navigate(`/model-lab?predict=${detail.movieId}`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/5 transition-colors"
                >
                  <span>{t.drawer.inspectMathBtn}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
