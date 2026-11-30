import { Calculator, GitCompare, Search, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LanguageToggle } from '../components/LanguageToggle';
import { useMovieGraph } from '../context/MovieGraphContext';
import { translateGenre, translateModelInfo } from '../i18n/translations';
import {
  fetchModelMetrics,
  fetchMovieSimilarity,
  fetchPredictionBreakdown,
  searchMovies,
  uploadDatasetCsvs,
} from '../lib/api';
import type {
  EvaluationReport,
  MovieSummary,
  PredictionBreakdown,
  SimilarityComparison,
} from '../types/moviegraph';

export function ModelLabPage() {
  const [searchParams] = useSearchParams();
  const {
    lang,
    t,
    profileId,
    datasetStats,
    userRatings,
    refreshAll,
    notify,
  } = useMovieGraph();

  const [evaluation, setEvaluation] = useState<EvaluationReport | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(true);

  const [simQuery1, setSimQuery1] = useState('Matrix, The (1999)');
  const [simQuery2, setSimQuery2] = useState('Inception (2010)');
  const [simResults1, setSimResults1] = useState<MovieSummary[]>([]);
  const [simResults2, setSimResults2] = useState<MovieSummary[]>([]);
  const [simMovieId1, setSimMovieId1] = useState<number>(2571);
  const [simMovieId2, setSimMovieId2] = useState<number>(79132);
  const [similarityData, setSimilarityData] = useState<SimilarityComparison | null>(null);
  const [loadingSim, setLoadingSim] = useState(false);

  const initialPredictParam = searchParams.get('predict');
  const [predQuery, setPredQuery] = useState('');
  const [predResults, setPredResults] = useState<MovieSummary[]>([]);
  const [predMovieId, setPredMovieId] = useState<number>(
    initialPredictParam ? Number(initialPredictParam) : 318
  );
  const [predictionData, setPredictionData] = useState<PredictionBreakdown | null>(null);
  const [loadingPred, setLoadingPred] = useState(false);

  const [showUpload, setShowUpload] = useState(false);
  const [datasetNameInput, setDatasetNameInput] = useState('Custom MovieLens CSV');
  const [moviesFileText, setMoviesFileText] = useState<string>('');
  const [ratingsFileText, setRatingsFileText] = useState<string>('');
  const [tagsFileText, setTagsFileText] = useState<string>('');
  const [uploadingCsv, setUploadingCsv] = useState(false);

  useEffect(() => {
    setLoadingMetrics(true);
    fetchModelMetrics()
      .then(setEvaluation)
      .catch((err) => {
        notify(
          err instanceof Error ? err.message : 'Failed to fetch model evaluation.',
          'error'
        );
      })
      .finally(() => setLoadingMetrics(false));
  }, [notify]);

  useEffect(() => {
    if (!simMovieId1 || !simMovieId2) return;
    let cancelled = false;
    setLoadingSim(true);
    fetchMovieSimilarity(simMovieId1, simMovieId2)
      .then((res) => {
        if (!cancelled) setSimilarityData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSim(false);
      });
    return () => {
      cancelled = true;
    };
  }, [simMovieId1, simMovieId2]);

  useEffect(() => {
    if (!predMovieId) return;
    let cancelled = false;
    setLoadingPred(true);
    fetchPredictionBreakdown(profileId ?? '', predMovieId)
      .then((res) => {
        if (!cancelled) setPredictionData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPred(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId, predMovieId, userRatings.length]);

  const handleSearchMovies = async (
    q: string,
    setter: (items: MovieSummary[]) => void
  ) => {
    if (!q.trim()) {
      setter([]);
      return;
    }
    try {
      const res = await searchMovies({ q: q.trim(), limit: 6 });
      setter(res.items);
    } catch {
      setter([]);
    }
  };

  const handleFileRead = (
    file: File | undefined,
    setter: (content: string) => void
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsText(file);
  };

  const handleUploadSubmit = async () => {
    if (!moviesFileText || !ratingsFileText) {
      notify('Please select both movies.csv and ratings.csv files.', 'error');
      return;
    }
    setUploadingCsv(true);
    try {
      const res = await uploadDatasetCsvs({
        moviesCsv: moviesFileText,
        ratingsCsv: ratingsFileText,
        tagsCsv: tagsFileText || undefined,
        datasetName: datasetNameInput,
      });
      setEvaluation(res.evaluation);
      await refreshAll();
      setShowUpload(false);
      notify(
        `Loaded "${res.stats.datasetName}" (${res.stats.totalMovies} movies, ${res.stats.totalRatings} ratings).`,
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'CSV upload validation failed.',
        'error'
      );
    } finally {
      setUploadingCsv(false);
    }
  };

  const chartComparisonData =
    evaluation?.models.map((m) => ({
      name:
        m.modelId === 'popularity'
          ? lang === 'ru'
            ? 'Популярность'
            : 'Popularity'
          : m.modelId === 'item_cf'
            ? 'Item-Based CF'
            : 'Truncated SVD',
      RMSE: m.rmse,
      MAE: m.mae,
      Precision10: Number((m.precisionAt10 * 100).toFixed(2)),
      Recall10: Number((m.recallAt10 * 100).toFixed(2)),
    })) ?? [];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-10 lg:px-10 space-y-12">
      {/* Page Header */}
      <section className="flex flex-col gap-5 border-b border-white/10 pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <LanguageToggle />
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl text-balance">
            {t.modelLab.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-300">{t.modelLab.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowUpload((s) => !s)}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0E1320] px-4 py-2.5 text-xs font-semibold text-slate-100 hover:border-violet-400/50 transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="h-4 w-4 text-violet-300" />
          <span>{showUpload ? t.modelLab.closeImporter : t.modelLab.uploadCsvBtn}</span>
        </button>
      </section>

      {/* Optional CSV Upload Panel */}
      {showUpload && (
        <section className="rounded-xl border border-violet-500/30 bg-[#0E1320] p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              {t.modelLab.importerTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">{t.modelLab.importerDesc}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300">{t.modelLab.datasetLabel}</span>
              <input
                type="text"
                value={datasetNameInput}
                onChange={(e) => setDatasetNameInput(e.target.value)}
                className="h-10 w-full rounded-lg border border-white/15 bg-[#07090F] px-3 text-xs text-slate-100"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300">{t.modelLab.moviesRequired}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => handleFileRead(e.target.files?.[0], setMoviesFileText)}
                className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-violet-600/20 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-violet-200"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300">{t.modelLab.ratingsRequired}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => handleFileRead(e.target.files?.[0], setRatingsFileText)}
                className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-violet-600/20 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-violet-200"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300">{t.modelLab.tagsOptional}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => handleFileRead(e.target.files?.[0], setTagsFileText)}
                className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-semibold text-slate-200"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={uploadingCsv || !moviesFileText || !ratingsFileText}
              onClick={() => void handleUploadSubmit()}
              className="rounded-lg bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {uploadingCsv ? t.modelLab.retraining : t.modelLab.loadAndEval}
            </button>
          </div>
        </section>
      )}

      {/* Section 1: Dataset Overview & Rating Distribution */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#0E1320] p-6 space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-50">
              {t.modelLab.matrixOverview}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t.modelLab.source}: {datasetStats?.datasetName ?? '—'}
              {datasetStats?.isDemo ? t.modelLab.demoSuffix : ''}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="border-t border-white/10 pt-3">
              <div className="text-xs text-slate-400">{t.modelLab.usersRows}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-50">
                {datasetStats?.totalUsers.toLocaleString() ?? '—'}
              </div>
            </div>
            <div className="border-t border-white/10 pt-3">
              <div className="text-xs text-slate-400">{t.modelLab.moviesCols}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-50">
                {datasetStats?.totalMovies.toLocaleString() ?? '—'}
              </div>
            </div>
            <div className="border-t border-white/10 pt-3">
              <div className="text-xs text-slate-400">{t.modelLab.observedRatings}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-50">
                {datasetStats?.totalRatings.toLocaleString() ?? '—'}
              </div>
            </div>
            <div className="border-t border-white/10 pt-3">
              <div className="text-xs text-slate-400">{t.modelLab.matrixSparsity}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-cyan-300">
                {datasetStats ? `${(datasetStats.sparsity * 100).toFixed(2)}%` : '—'}
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-400">
            {t.modelLab.sparsityNote(
              datasetStats ? (datasetStats.sparsity * 100).toFixed(2) : '98'
            )}
          </p>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0E1320] p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-50">
                {t.modelLab.ratingDistTitle}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t.modelLab.ratingDistSub(
                  datasetStats ? datasetStats.avgRating.toFixed(2) : '—'
                )}
              </p>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datasetStats?.ratingDistribution ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} tickLine={false} />
                <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B0E17',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name={t.universe.ratings} radius={[4, 4, 0, 0]}>
                  {(datasetStats?.ratingDistribution ?? []).map((entry) => (
                    <Cell
                      key={entry.label}
                      fill={entry.rating >= 3.5 ? '#8B5CF6' : '#06B6D4'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Section 2: Algorithm Comparison */}
      <section className="space-y-6 rounded-xl border border-white/10 bg-[#0E1320] p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-50">
              {t.modelLab.evalTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {evaluation
                ? t.modelLab.evalSplitSub(
                    evaluation.trainRatingsCount.toLocaleString(),
                    evaluation.testRatingsCount.toLocaleString(),
                    evaluation.evaluatedUsersCount
                  )
                : t.modelLab.evalComputing}
            </p>
          </div>
        </div>

        {loadingMetrics && !evaluation ? (
          <div className="h-56 animate-pulse rounded-lg bg-white/5" />
        ) : evaluation ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-slate-400">
                    <th className="pb-3 pr-4 font-medium">{t.modelLab.colModel}</th>
                    <th className="pb-3 px-3 font-medium text-right">RMSE ↓</th>
                    <th className="pb-3 px-3 font-medium text-right">MAE ↓</th>
                    <th className="pb-3 px-3 font-medium text-right">Precision@10 ↑</th>
                    <th className="pb-3 px-3 font-medium text-right">Recall@10 ↑</th>
                    <th className="pb-3 pl-3 font-medium text-right">{t.modelLab.colCoverage}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {evaluation.models.map((m) => {
                    const info = translateModelInfo(m.modelId, lang, m.name, m.description);
                    return (
                      <tr key={m.modelId} className="hover:bg-white/[0.02]">
                        <td className="py-4 pr-4">
                          <div className="font-display font-semibold text-slate-100">
                            {info.name}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400 max-w-md">
                            {info.description}
                          </div>
                        </td>
                        <td className="py-4 px-3 text-right font-mono tabular-nums text-cyan-300">
                          {m.rmse.toFixed(4)}
                        </td>
                        <td className="py-4 px-3 text-right font-mono tabular-nums text-slate-200">
                          {m.mae.toFixed(4)}
                        </td>
                        <td className="py-4 px-3 text-right font-mono tabular-nums text-amber-300">
                          {(m.precisionAt10 * 100).toFixed(2)}%
                        </td>
                        <td className="py-4 px-3 text-right font-mono tabular-nums text-violet-300">
                          {(m.recallAt10 * 100).toFixed(2)}%
                        </td>
                        <td className="py-4 pl-3 text-right font-mono tabular-nums text-slate-300">
                          {(m.coverage * 100).toFixed(2)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-6 pt-4 border-t border-white/10 lg:grid-cols-2">
              <div className="h-60">
                <div className="mb-2 text-xs font-medium text-slate-300">
                  {t.modelLab.errChartTitle}
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                    <YAxis stroke="#94A3B8" fontSize={12} domain={[0, 1.2]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B0E17',
                        borderColor: 'rgba(255,255,255,0.15)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="RMSE" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="MAE" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="h-60">
                <div className="mb-2 text-xs font-medium text-slate-300">
                  {t.modelLab.rankChartTitle}
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                    <YAxis stroke="#94A3B8" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B0E17',
                        borderColor: 'rgba(255,255,255,0.15)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="Precision10"
                      name="Precision@10 (%)"
                      fill="#F59E0B"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Recall10"
                      name="Recall@10 (%)"
                      fill="#8B5CF6"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-5 md:grid-cols-3 text-xs leading-relaxed text-slate-300">
              <div>
                <h3 className="font-semibold text-slate-100">RMSE &amp; MAE</h3>
                <p className="mt-1 text-slate-400">{t.modelLab.rmseDesc}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-100">Precision@10 &amp; Recall@10</h3>
                <p className="mt-1 text-slate-400">{t.modelLab.precDesc}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-100">{t.modelLab.covTitle}</h3>
                <p className="mt-1 text-slate-400">{t.modelLab.covDesc}</p>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {/* Section 3: Interactive Similarity Explorer */}
      <section className="rounded-xl border border-white/10 bg-[#0E1320] p-6 space-y-6">
        <div className="flex items-start gap-3">
          <GitCompare className="mt-1 h-5 w-5 text-cyan-300 shrink-0" />
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-50">
              {t.modelLab.simExplorerTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">{t.modelLab.simExplorerSub}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="relative space-y-1.5">
            <label className="text-xs font-medium text-slate-300">{t.modelLab.movieA}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={simQuery1}
                onChange={(e) => {
                  setSimQuery1(e.target.value);
                  void handleSearchMovies(e.target.value, setSimResults1);
                }}
                className="h-10 w-full rounded-lg border border-white/15 bg-[#07090F] pl-9 pr-3 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                placeholder={t.modelLab.searchMovieA}
              />
            </div>
            {simResults1.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-lg border border-white/15 bg-[#0B0E17] shadow-xl">
                {simResults1.map((m) => (
                  <button
                    key={m.movieId}
                    type="button"
                    onClick={() => {
                      setSimMovieId1(m.movieId);
                      setSimQuery1(m.title);
                      setSimResults1([]);
                    }}
                    className="block w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/5"
                  >
                    {m.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative space-y-1.5">
            <label className="text-xs font-medium text-slate-300">{t.modelLab.movieB}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={simQuery2}
                onChange={(e) => {
                  setSimQuery2(e.target.value);
                  void handleSearchMovies(e.target.value, setSimResults2);
                }}
                className="h-10 w-full rounded-lg border border-white/15 bg-[#07090F] pl-9 pr-3 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                placeholder={t.modelLab.searchMovieB}
              />
            </div>
            {simResults2.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-lg border border-white/15 bg-[#0B0E17] shadow-xl">
                {simResults2.map((m) => (
                  <button
                    key={m.movieId}
                    type="button"
                    onClick={() => {
                      setSimMovieId2(m.movieId);
                      setSimQuery2(m.title);
                      setSimResults2([]);
                    }}
                    className="block w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/5"
                  >
                    {m.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {loadingSim ? (
          <div className="h-40 animate-pulse rounded-lg bg-white/5" />
        ) : similarityData ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 grid grid-cols-2 gap-4 rounded-xl border border-white/10 bg-[#0B0F1B] p-5">
              <div>
                <div className="text-xs text-slate-400">{t.modelLab.rawCosine}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-cyan-300">
                  {similarityData.rawCosineSimilarity.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">{t.modelLab.shrinkageWeight}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-violet-300">
                  {similarityData.shrinkageSimilarity.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">{t.modelLab.coRatingUsers}</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-100">
                  {similarityData.coRatedUserCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">{t.modelLab.pearsonShared}</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-300">
                  {similarityData.pearsonCorrelation !== null
                    ? similarityData.pearsonCorrelation.toFixed(4)
                    : 'N/A'}
                </div>
              </div>
              <div className="col-span-2 border-t border-white/10 pt-3 text-xs text-slate-400 space-y-1">
                <div>
                  <span className="text-slate-200 font-medium">{similarityData.movie1.title}</span>:{' '}
                  {similarityData.movie1.avgRating.toFixed(2)}★ ({similarityData.movie1.ratingCount})
                </div>
                <div>
                  <span className="text-slate-200 font-medium">{similarityData.movie2.title}</span>:{' '}
                  {similarityData.movie2.avgRating.toFixed(2)}★ ({similarityData.movie2.ratingCount})
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0B0F1B] p-4">
              <div className="mb-2 text-xs font-medium text-slate-300">
                {t.modelLab.sharedPatternsTitle}
              </div>
              {similarityData.sharedPatterns.length === 0 ? (
                <div className="flex h-44 items-center justify-center text-xs text-slate-400">
                  {t.modelLab.noSharedUsers}
                </div>
              ) : (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis
                        type="number"
                        dataKey="rating1"
                        name={similarityData.movie1.title}
                        domain={[0.5, 5]}
                        stroke="#94A3B8"
                        fontSize={11}
                      />
                      <YAxis
                        type="number"
                        dataKey="rating2"
                        name={similarityData.movie2.title}
                        domain={[0.5, 5]}
                        stroke="#94A3B8"
                        fontSize={11}
                      />
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        contentStyle={{
                          backgroundColor: '#0B0E17',
                          borderColor: 'rgba(255,255,255,0.15)',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Scatter
                        name="Co-Raters"
                        data={similarityData.sharedPatterns}
                        fill="#22D3EE"
                        fillOpacity={0.75}
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>

      {/* Section 4: Interactive Prediction Explorer */}
      <section className="rounded-xl border border-white/10 bg-[#0E1320] p-6 space-y-6">
        <div className="flex items-start gap-3">
          <Calculator className="mt-1 h-5 w-5 text-amber-300 shrink-0" />
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-50">
              {t.modelLab.predExplorerTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t.modelLab.predExplorerSub(userRatings.length)}
            </p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={predQuery}
            onChange={(e) => {
              setPredQuery(e.target.value);
              void handleSearchMovies(e.target.value, setPredResults);
            }}
            placeholder={t.modelLab.predSearchPlaceholder}
            className="h-10 w-full rounded-lg border border-white/15 bg-[#07090F] pl-9 pr-3 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
          />
          {predResults.length > 0 && (
            <div className="absolute z-20 mt-1 w-full rounded-lg border border-white/15 bg-[#0B0E17] shadow-xl">
              {predResults.map((m) => (
                <button
                  key={m.movieId}
                  type="button"
                  onClick={() => {
                    setPredMovieId(m.movieId);
                    setPredQuery(m.title);
                    setPredResults([]);
                  }}
                  className="block w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/5"
                >
                  {m.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {loadingPred ? (
          <div className="h-36 animate-pulse rounded-lg bg-white/5" />
        ) : predictionData ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#0B0F1B] p-5 space-y-3">
              <div className="text-xs text-slate-400">{t.modelLab.targetMovie}</div>
              <div className="font-display text-lg font-bold text-slate-50">
                {predictionData.title}
              </div>
              <div className="text-xs text-slate-400">
                {predictionData.genres.map((g) => translateGenre(g, lang)).join(' · ')} ·{' '}
                {predictionData.datasetAvgRating.toFixed(2)}★ ({predictionData.datasetRatingCount})
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-3">
                <div>
                  <div className="text-xs text-slate-400">{t.modelLab.estimatedRating}</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-amber-300">
                    {predictionData.estimatedRating.toFixed(2)} / 5
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.modelLab.yourMeanRating}</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-violet-300">
                    {predictionData.userMeanRating.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-[#07090F] p-3 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                {predictionData.formulaSummary}
              </div>
              {predictionData.fallbackReason && (
                <p className="text-xs text-amber-300">
                  {predictionData.userRatingsCount === 0
                    ? t.drawer.fallbackNoRatings
                    : t.drawer.fallbackNoOverlap}
                </p>
              )}
            </div>

            <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0B0F1B] p-5 space-y-3">
              <div className="text-xs font-medium text-slate-300">
                {t.modelLab.contributingTitle}
              </div>
              {predictionData.neighborsUsed.length === 0 ? (
                <p className="text-xs text-slate-400">{t.modelLab.noPredOverlap}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="pb-2 font-medium">{t.modelLab.colRatedMovie}</th>
                        <th className="pb-2 text-right font-medium">{t.modelLab.colYourRating}</th>
                        <th className="pb-2 text-right font-medium">{t.modelLab.colCosine}</th>
                        <th className="pb-2 text-right font-medium">{t.modelLab.colWeight}</th>
                        <th className="pb-2 text-right font-medium">{t.modelLab.colWeightedDev}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {predictionData.neighborsUsed.map((n) => (
                        <tr key={n.movieId}>
                          <td className="py-2 pr-3 text-slate-200">{n.title}</td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-200">
                            {n.userRating.toFixed(1)}★
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-cyan-300">
                            {n.rawCosine.toFixed(4)}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-violet-300">
                            {n.similarity.toFixed(4)}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-amber-300">
                            {n.contributionWeight >= 0 ? '+' : ''}
                            {n.contributionWeight.toFixed(4)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
