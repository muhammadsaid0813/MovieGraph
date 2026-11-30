import {
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Info,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LanguageToggle } from '../components/LanguageToggle';
import { MovieUniverse2DFallback } from '../components/MovieUniverse2DFallback';
import type { UniverseFilterMode } from '../components/MovieUniverse3D';
import { StarRatingInput } from '../components/StarRatingInput';
import { useMovieGraph } from '../context/MovieGraphContext';
import { translateGenre } from '../i18n/translations';
import { fetchMovieDetail, fetchUniverseGraph, searchMovies } from '../lib/api';
import type {
  GraphNode,
  MovieDetail,
  MovieGraphPayload,
  MovieSummary,
} from '../types/moviegraph';

const LazyMovieUniverse3D = lazy(() =>
  import('../components/MovieUniverse3D').then((m) => ({ default: m.MovieUniverse3D }))
);

export function UniversePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, t, profileId, ratingsMap, rateMovie, deleteRating, notify } =
    useMovieGraph();

  const initialMovieParam = searchParams.get('movie');
  const initialMovieId = initialMovieParam ? Number(initialMovieParam) : undefined;

  const [graph, setGraph] = useState<MovieGraphPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(
    initialMovieId ?? null
  );
  const [inspectorDetail, setInspectorDetail] = useState<MovieDetail | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const [filterMode, setFilterMode] = useState<UniverseFilterMode>('all');
  const [showEdges, setShowEdges] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [use2DMode, setUse2DMode] = useState(false);

  const [focusTrigger, setFocusTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MovieSummary[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const loadGraph = useCallback(
    async (opts: { movieId?: number; mode?: 'movie' | 'profile' }) => {
      setLoading(true);
      setError(null);
      try {
        const payload = await fetchUniverseGraph({
          movieId: opts.movieId,
          profileId: profileId ?? undefined,
          mode: opts.mode,
        });
        setGraph(payload);
        setSelectedNodeId(payload.centerMovieId);
        setResetTrigger((tr) => tr + 1);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load 3D movie universe.'
        );
      } finally {
        setLoading(false);
      }
    },
    [profileId]
  );

  useEffect(() => {
    const paramMovie = searchParams.get('movie');
    const parsedId = paramMovie ? Number(paramMovie) : undefined;
    void loadGraph({
      movieId: parsedId && Number.isFinite(parsedId) ? parsedId : undefined,
      mode: parsedId ? 'movie' : undefined,
    });
  }, [searchParams, loadGraph]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      searchMovies({ q: searchQuery.trim(), limit: 8 })
        .then((res) => setSearchResults(res.items))
        .catch(() => {});
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectNode = useCallback((node: GraphNode) => {
    setSelectedNodeId(node.id);
    setInspectorOpen(true);
    fetchMovieDetail(node.id)
      .then(setInspectorDetail)
      .catch(() => {});
  }, []);

  const handleCenterOnMovie = (movieId: number) => {
    setSearchOpen(false);
    setSearchQuery('');
    setInspectorOpen(false);
    setSearchParams({ movie: String(movieId) });
  };

  const handleMyTasteGraph = () => {
    if (ratingsMap.size === 0) {
      notify(t.toasts.rateOneForGraph, 'info');
    }
    setInspectorOpen(false);
    setSearchParams({});
    void loadGraph({ mode: 'profile' });
  };

  const handleWebGLUnavailable = useCallback(() => {
    setUse2DMode(true);
  }, []);

  const selectedGraphNode =
    graph?.nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="relative h-[calc(100vh-4rem)] w-full overflow-hidden bg-[#07090F]">
      {/* Main 3D / 2D Stage */}
      {loading && !graph ? (
        <div className="flex h-full w-full items-center justify-center">
          <div className="text-center space-y-2">
            <Compass className="mx-auto h-8 w-8 text-cyan-400 animate-spin" />
            <p className="text-sm text-slate-300">{t.universe.computing}</p>
          </div>
        </div>
      ) : error ? (
        <div className="flex h-full w-full items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-rose-500/30 bg-[#140E16] p-6 text-center space-y-3">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={() => void loadGraph({})}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
            >
              {t.universe.retry}
            </button>
          </div>
        </div>
      ) : graph ? (
        use2DMode ? (
          <MovieUniverse2DFallback
            graph={graph}
            selectedNodeId={selectedNodeId}
            filterMode={filterMode}
            showEdges={showEdges}
            onSelectNode={handleSelectNode}
          />
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center text-sm text-slate-400">
                {t.universe.initializing}
              </div>
            }
          >
            <LazyMovieUniverse3D
              graph={graph}
              selectedNodeId={selectedNodeId}
              filterMode={filterMode}
              showEdges={showEdges}
              focusTrigger={focusTrigger}
              resetTrigger={resetTrigger}
              onSelectNode={handleSelectNode}
              onWebGLUnavailable={handleWebGLUnavailable}
            />
          </Suspense>
        )
      ) : null}

      {/* Minimal Top-Left Header Readout (no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute left-5 top-5 z-10 flex flex-wrap items-center gap-3 max-w-2xl">
        <div className="pointer-events-auto inline-flex items-center gap-3 rounded-xl border border-white/15 bg-[#0B0E17]/92 px-4 py-2.5 shadow-lg">
          <div>
            <div className="text-[11px] text-cyan-300 font-medium">
              {graph?.mode === 'profile' ? t.universe.profileMode : t.universe.movieMode}
            </div>
            <div className="font-display text-sm font-semibold text-slate-50 truncate max-w-[230px] sm:max-w-xs">
              {selectedGraphNode?.title ?? t.universe.selectPrompt}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setUse2DMode((v) => !v)}
            className="ml-2 rounded-md border border-white/15 bg-[#13192B] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 whitespace-nowrap"
          >
            {use2DMode ? t.universe.switchTo3D : t.universe.switchTo2D}
          </button>
        </div>

        <div className="pointer-events-auto">
          <LanguageToggle />
        </div>
      </div>

      {/* Click-triggered Node Inspector Side Panel (Right) */}
      {inspectorOpen && selectedGraphNode && (
        <aside className="absolute right-5 top-5 bottom-24 z-20 flex w-80 sm:w-96 flex-col rounded-xl border border-white/15 bg-[#0B0E17]/95 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="font-mono text-xs tabular-nums text-cyan-300">
              {t.universe.nodePrefix} #{selectedGraphNode.id} ·{' '}
              {t.universe.roleLabels[selectedGraphNode.role]}
            </span>
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              aria-label={t.drawer.close}
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-50 leading-snug">
                {selectedGraphNode.title}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {selectedGraphNode.genres.map((g) => translateGenre(g, lang)).join(' · ')}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-[#121726] p-3 text-center">
              <div>
                <div className="text-[11px] text-slate-400">{t.universe.datasetAvg}</div>
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-100">
                  {selectedGraphNode.avgRating.toFixed(2)}★
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t.universe.ratings}</div>
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-100">
                  {selectedGraphNode.ratingCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {selectedGraphNode.estimatedRating ? t.universe.estMatch : t.universe.simToCore}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-amber-300">
                  {selectedGraphNode.estimatedRating
                    ? `${selectedGraphNode.estimatedRating.toFixed(2)}★`
                    : selectedGraphNode.similarityToCenter.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121726] p-3 space-y-2">
              <div className="text-xs font-medium text-slate-300">{t.universe.rateMovie}</div>
              <StarRatingInput
                size="sm"
                value={ratingsMap.get(selectedGraphNode.id) ?? null}
                onChange={(val) =>
                  void rateMovie(
                    selectedGraphNode.id,
                    val,
                    selectedGraphNode.cleanTitle
                  )
                }
                onClear={
                  ratingsMap.has(selectedGraphNode.id)
                    ? () => void deleteRating(selectedGraphNode.id)
                    : undefined
                }
              />
            </div>

            {selectedGraphNode.id !== graph?.centerMovieId && (
              <button
                type="button"
                onClick={() => handleCenterOnMovie(selectedGraphNode.id)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>{t.universe.setCenter}</span>
              </button>
            )}

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                {t.universe.topSimilar}
              </div>
              <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0E1320]">
                {(inspectorDetail?.movieId === selectedGraphNode.id
                  ? inspectorDetail.similarMovies.slice(0, 6)
                  : []
                ).map((sim) => (
                  <button
                    key={sim.movieId}
                    type="button"
                    onClick={() => handleCenterOnMovie(sim.movieId)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-white/5 transition-colors"
                  >
                    <span className="truncate text-slate-200">{sim.title}</span>
                    <span className="font-mono tabular-nums text-cyan-300 shrink-0">
                      cos {sim.rawCosine.toFixed(2)}
                    </span>
                  </button>
                ))}
                {inspectorDetail?.movieId !== selectedGraphNode.id && (
                  <div className="p-3 text-xs text-slate-500">{t.universe.loadingNeighbors}</div>
                )}
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Legend Popover */}
      {legendOpen && graph && (
        <div className="absolute bottom-24 left-1/2 z-20 w-[min(640px,92vw)] -translate-x-1/2 rounded-xl border border-white/15 bg-[#0B0E17]/95 p-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3">
            <span className="text-xs font-semibold text-slate-100">
              {t.universe.legendTitle}
            </span>
            <button
              type="button"
              onClick={() => setLegendOpen(false)}
              className="text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div className="space-y-1.5">
              <div className="font-medium text-slate-300">{t.universe.legendRulesTitle}</div>
              <div className="flex items-center gap-2 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
                <span>{t.universe.legendCyan}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-amber-400" />
                <span>{t.universe.legendAmber}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-violet-400" />
                <span>{t.universe.legendViolet}</span>
              </div>
              <p className="pt-1 text-[11px] text-slate-400">{t.universe.legendNote}</p>
            </div>

            <div className="space-y-1.5">
              <div className="font-medium text-slate-300">{t.universe.legendGenresTitle}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {graph.genreLegend.slice(0, 10).map((g) => (
                  <div key={g.genre} className="flex items-center gap-2 text-slate-300">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: g.color }}
                    />
                    <span className="truncate">
                      {translateGenre(g.genre, lang)} ({g.count})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 flex w-[min(980px,95vw)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-white/15 bg-[#0B0E17]/95 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>{t.universe.showControls}</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>{t.universe.hideControls}</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto relative flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#0B0E17]/95 px-4 py-3 shadow-2xl">
            {/* Search movie to center */}
            <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder={t.universe.searchPlaceholder}
                className="h-9 w-full rounded-lg border border-white/15 bg-[#121726] pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              {searchOpen && searchResults.length > 0 && (
                <div className="absolute bottom-11 left-0 right-0 z-30 max-h-60 overflow-y-auto rounded-lg border border-white/15 bg-[#0E1320] shadow-2xl">
                  {searchResults.map((m) => (
                    <button
                      key={m.movieId}
                      type="button"
                      onClick={() => handleCenterOnMovie(m.movieId)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-slate-200 hover:bg-violet-600/20"
                    >
                      <span className="truncate">{m.title}</span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                        {m.ratingCount}★
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Filter segmented buttons */}
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121726] p-1">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Layers className="h-3 w-3" />
                <span>{t.universe.filterAll}</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('recommended')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterMode === 'recommended'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>{t.universe.filterRec}</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('similar')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterMode === 'similar'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span>{t.universe.filterSim}</span>
              </button>
            </div>

            {/* Graph View Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowEdges((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121726] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25 whitespace-nowrap"
              >
                {showEdges ? (
                  <Eye className="h-3.5 w-3.5 text-cyan-300" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                <span>{t.universe.lines}</span>
              </button>

              <button
                type="button"
                onClick={() => setFocusTrigger((tr) => tr + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121726] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25 whitespace-nowrap"
              >
                <Crosshair className="h-3.5 w-3.5 text-cyan-300" />
                <span>{t.universe.focus}</span>
              </button>

              <button
                type="button"
                onClick={handleMyTasteGraph}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121726] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-violet-400/50 whitespace-nowrap"
              >
                <User className="h-3.5 w-3.5 text-violet-300" />
                <span>{t.universe.myGraph}</span>
              </button>

              <button
                type="button"
                onClick={() => setResetTrigger((tr) => tr + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121726] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.universe.reset}</span>
              </button>

              <button
                type="button"
                onClick={() => setLegendOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  legendOpen
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/10 bg-[#121726] text-slate-200 hover:border-white/25'
                }`}
              >
                <Info className="h-3.5 w-3.5" />
                <span>{t.universe.legend}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
