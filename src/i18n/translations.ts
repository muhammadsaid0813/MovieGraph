import type { RecommendationItem } from '../types/moviegraph';

export type Language = 'en' | 'ru';

export const GENRE_RU: Record<string, string> = {
  All: 'Все жанры',
  Action: 'Боевик',
  Adventure: 'Приключения',
  Animation: 'Анимация',
  Children: 'Детский',
  Comedy: 'Комедия',
  Crime: 'Криминал',
  Documentary: 'Документальный',
  Drama: 'Драма',
  Fantasy: 'Фэнтези',
  'Film-Noir': 'Нуар',
  Horror: 'Ужасы',
  IMAX: 'IMAX',
  Musical: 'Мюзикл',
  Mystery: 'Детектив',
  Romance: 'Мелодрама',
  'Sci-Fi': 'Фантастика',
  Thriller: 'Триллер',
  War: 'Военный',
  Western: 'Вестерн',
  Unclassified: 'Без жанра',
};

export function translateGenre(genre: string, lang: Language): string {
  if (lang === 'ru') {
    return GENRE_RU[genre] ?? genre;
  }
  return genre === 'All' ? 'All' : genre;
}

export function formatRecommendationExplanation(
  rec: RecommendationItem,
  lang: Language
): string {
  if (lang === 'en') return rec.explanation;

  if (rec.isFallback) {
    return `Базовая рекомендация по популярности (${rec.ratingCount} оценок в датасете, ср. ${rec.avgRating.toFixed(2)}★). Оцените минимум 5 фильмов, чтобы включить коллаборативную фильтрацию.`;
  }

  const drivers = rec.contributingMovies;
  if (drivers.length === 0) {
    return `Прогнозируемая оценка ${rec.estimatedRating.toFixed(2)} / 5 на основе общих паттернов оценок.`;
  }

  const genresRu = rec.genres
    .slice(0, 2)
    .map((g) => translateGenre(g, 'ru'))
    .join(' / ');

  if (drivers.length === 1) {
    const d = drivers[0];
    return `Схожие паттерны оценок (${(d.rawCosine * 100).toFixed(0)}% косинусной близости у ${d.coRatedCount} общих зрителей) с фильмом «${d.title}», которому вы поставили ${d.userRating.toFixed(1)}★.`;
  }

  const p = drivers[0];
  const s = drivers[1];
  return `Согласуется с вашими оценками фильмов «${p.title}» (${p.userRating.toFixed(1)}★, cos=${p.rawCosine.toFixed(2)}) и «${s.title}» (${s.userRating.toFixed(1)}★, cos=${s.rawCosine.toFixed(2)}), давая совпадение ${(rec.similarityScore * 100).toFixed(0)}% в жанрах ${genresRu}.`;
}

export function translateModelInfo(
  modelId: 'popularity' | 'item_cf' | 'svd',
  lang: Language,
  fallbackName: string,
  fallbackDesc: string
): { name: string; description: string } {
  if (lang === 'en') {
    return { name: fallbackName, description: fallbackDesc };
  }
  switch (modelId) {
    case 'popularity':
      return {
        name: 'Базовая модель популярности',
        description:
          'Неперсонализированное байесовское среднее рейтинга фильмов по консенсусу всего сообщества.',
      };
    case 'item_cf':
      return {
        name: 'Item-Based Коллаборативная фильтрация',
        description:
          'Разреженное косинусное сходство по векторам оценок с усадочным весом, K=35 ближайших соседей и прогнозом по отклонениям от среднего.',
      };
    case 'svd':
      return {
        name: 'Truncated SVD (Матричная факторизация)',
        description:
          'Регуляризованная модель с 20 латентными факторами и смещениями, обученная методом SGD на разреженной обучающей выборке.',
      };
  }
}

export const TRANSLATIONS = {
  en: {
    nav: {
      discover: 'Discover',
      recommendations: 'Recommendations',
      universe: '3D Universe',
      modelLab: 'Model Lab',
      buildProfile: 'Build Taste Profile',
      profileCount: (n: number) => `Taste Profile (${n})`,
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
    },
    common: {
      languageLabel: 'Language',
      catalog: 'Catalog',
      estRating: (val: string) => `Est. ${val} / 5`,
      yourRating: (val: string) => `Your rating ${val}★`,
      ratingsShort: (n: number) => `${n} ratings`,
      matchPct: (pct: string) => `Match ${pct}%`,
      avgAndCount: (avg: string, count: number) => `Avg ${avg} · ${count} ratings`,
      inspect: 'Inspect',
      open3DTitle: 'Open in 3D Universe',
      starsLabel: 'Rate movie from 0.5 to 5.0 stars',
      removeRating: 'Remove rating',
      footerNote: 'MovieGraph · Real-data collaborative filtering & 3D similarity explorer',
    },
    toasts: {
      rated: (title: string | undefined, rating: string) =>
        title ? `Rated "${title}" ${rating} stars` : `Saved ${rating}-star rating`,
      removed: 'Rating removed from taste profile',
      connectError: 'Failed to connect to MovieGraph server.',
      rateOneForGraph: 'Rate at least one movie first to anchor your personalized taste graph.',
    },
    drawer: {
      dialogLabel: 'Movie Details',
      recordPrefix: 'Movie Record',
      close: 'Close movie details',
      loadError: 'Could not load movie details.',
      communityTags: 'Community tags:',
      datasetAvg: 'Dataset Avg',
      totalRatings: 'Total Ratings',
      bayesianScore: 'Bayesian Score',
      yourTasteRating: 'Your Taste Rating',
      savedImmediate: 'Saved immediately to your guest profile',
      baselineEstimate: 'Baseline Rating Estimate',
      cfEstimate: 'Collaborative Rating Estimate',
      cfSummary: (mean: string, count: number) =>
        `Estimated using Item-Based Collaborative Filtering around your ${mean} mean rating across ${count} similar rated movies.`,
      fallbackNoRatings: 'No rated movies in profile yet; using Bayesian popularity baseline.',
      fallbackNoOverlap:
        'No co-rated user overlap between this movie and your rated movies; using Bayesian popularity baseline.',
      influentialMovies: 'Influential movies you rated',
      similarMovies: 'Most Similar Movies (Cosine KNN)',
      centerIn3D: 'Center in 3D Universe',
      noNeighbors: 'Not enough co-rating patterns for this movie in the dataset.',
      sharedRaters: (n: number) => `${n} shared raters`,
      explore3DBtn: 'Explore Neighborhood in 3D',
      inspectMathBtn: 'Inspect Math',
    },
    discover: {
      kickerPrefix: 'Item-Based Collaborative Filtering',
      heroTitle: 'Your next favorite movie is hidden in the data.',
      heroSubtitle:
        'Explore the universe of movies, discover connections, and find films that match your taste.',
      primaryCta: 'Explore Movie Universe',
      secondaryCtaBuild: 'Build My Taste Profile',
      secondaryCtaUpdate: (n: number) => `Update Taste Profile (${n})`,
      topologyTitle: 'Cosine Similarity Topology',
      sparseMatrix: 'Sparse Matrix',
      sparsityWord: 'sparsity',
      topologyCaption: 'Node distance encodes cosine similarity',
      inspectLabLink: 'Inspect ML Lab →',
      kpiMovies: 'Total Movies',
      kpiMoviesSub: 'Structured CSV catalog',
      kpiRatings: 'Total Ratings',
      kpiRatingsSub: (avg: string) => `Mean ${avg} stars`,
      kpiUsers: 'Total Users',
      kpiUsersSub: (med: number | string) => `Median ${med} ratings/user`,
      kpiGenres: 'Distinct Genres',
      kpiDemo: 'DEMO dataset active',
      kpiVerified: 'Verified MovieLens data',
      recsTitle: 'Recommended for Your Taste Profile',
      recsSub: (n: number) =>
        `Generated by Item-Based Collaborative Filtering from your ${n} saved ratings`,
      viewAllRecs: 'View all 10 recommendations →',
      trendingTitle: 'Highest-Consensus Movies in Dataset',
      trendingSub: 'Ranked by Bayesian damped rating across community reviews',
      recentTitle: 'Recently Explored',
      recentSub: 'Movies you inspected across the catalog and 3D Universe',
      recentEmpty:
        'You have not inspected any movies yet. Click Inspect on any film above or jump into the 3D Universe to begin exploring.',
    },
    onboarding: {
      title: "Let's understand your movie taste.",
      subtitle:
        'Rate a few movies to help our AI discover your preferences. Every rating is persisted to your guest profile and used directly by Item-Based Collaborative Filtering.',
      readyTitle: 'Profile ready for recommendations',
      minTitle: 'Minimum ratings required',
      ratedCounter: (n: number, min: number) => `${n} / ${min} rated`,
      readyHint: 'You can keep rating more movies or generate recommendations now.',
      needMoreHint: (rem: number) =>
        `Rate ${rem} more movie${rem === 1 ? '' : 's'} to unlock personalized picks.`,
      generateBtn: 'Generate Recommendations',
      searchPlaceholder: 'Search movies by title (e.g. Inception, Matrix, Toy Story)...',
      allGenres: 'All Genres',
      sortPopular: 'Most Rated',
      sortRating: 'Highest Rated',
      sortTitle: 'Title A–Z',
      showingCount: (shown: number, total: string) =>
        `Showing ${shown} of ${total} matching films`,
      halfStarHint: 'Click half-stars for 0.5 increments',
      noMatches:
        'No movies matched your search filter. Try clearing the search box or choosing All Genres.',
      savedTitle: 'Your Saved Ratings',
      savedSub: 'Persisted in SQLite across refreshes',
      savedEmpty:
        'Rate at least 5 movies on the left. Choose films you genuinely loved and disliked so the collaborative filter learns accurate rating deviations.',
      viewRecsBtn: 'View Personalized Recommendations',
      avgSuffix: (avg: string, count: number) => `${avg}★ avg (${count} ratings)`,
    },
    recommendations: {
      title: 'Movies selected for your taste.',
      subtitle:
        'Predicted ratings are estimated on the 0.5–5.0 star scale using Item-Based Collaborative Filtering and weighted cosine similarity deviations—not probability scores.',
      editRatings: (n: number) => `Edit Rated Movies (${n})`,
      viewUniverse: 'View My 3D Universe',
      fallbackTitle: (n: number) =>
        `Showing Popularity Baseline Fallback (${n} / 5 ratings saved)`,
      fallbackDesc:
        'Item-Based Collaborative Filtering activates once you rate at least 5 movies. Until then, MovieGraph displays Bayesian popularity fallback recommendations.',
      rateMoreBtn: (n: number) => `Rate ${n} More Movies`,
      genreLabel: 'Genre:',
      minEstLabel: 'Min estimated rating:',
      any: 'Any',
      sortPredicted: 'Sort by Estimated Rating',
      sortSimilarity: 'Sort by Similarity',
      emptyFiltered:
        'No recommendations matched your current genre or minimum estimated rating filter.',
      resetFilters: 'Reset Filters',
      baselineTag: 'Popularity Baseline',
      cfTag: 'Collaborative Match',
      datasetAvgLine: (avg: string, count: number) =>
        `Dataset avg ${avg}★ (${count} ratings)`,
      estLabel: 'Estimated rating',
      simLabel: (pct: string) => `Similarity ${pct}%`,
      influencedBy: 'Influenced by your rated movies:',
      inspectDetails: 'Inspect Details & Neighbors',
      explore3D: 'Explore in 3D',
    },
    universe: {
      computing: 'Computing 3D cosine similarity galaxy...',
      retry: 'Retry Graph Load',
      initializing: 'Initializing 3D renderer...',
      profileMode: 'Personalized Taste Constellation',
      movieMode: 'Movie Neighborhood Graph',
      selectPrompt: 'Select a movie node',
      switchTo3D: 'Switch to 3D',
      switchTo2D: '2D Fallback',
      nodePrefix: 'Node',
      roleLabels: {
        center: 'center',
        recommended: 'recommended',
        rated: 'rated',
        similar: 'similar',
        bridge: 'bridge',
      },
      datasetAvg: 'Dataset Avg',
      ratings: 'Ratings',
      estMatch: 'Est. Match',
      simToCore: 'Sim to Core',
      rateMovie: 'Rate this movie',
      setCenter: 'Set as Graph Center',
      topSimilar: 'Top Similar Movies (Cosine Similarity)',
      loadingNeighbors: 'Loading neighbors...',
      legendTitle: 'Universe Visual Encoding',
      legendRulesTitle: 'Node Rings & Spatial Rules',
      legendCyan: 'Cyan beacon: Selected / center movie',
      legendAmber: 'Amber halo: Personalized recommendation',
      legendViolet: 'Violet halo: Movie you rated',
      legendNote:
        'Node radius scales with log(rating count). Proximity reflects cosine similarity.',
      legendGenresTitle: 'Genre Colors in Current Graph',
      showControls: 'Show Controls',
      hideControls: 'Hide Controls',
      searchPlaceholder: 'Search movie to center graph...',
      filterAll: 'All',
      filterRec: 'Recommended',
      filterSim: 'Similar',
      lines: 'Lines',
      focus: 'Focus',
      myGraph: 'My Graph',
      reset: 'Reset',
      legend: 'Legend',
    },
    modelLab: {
      title: 'Inside the recommendation engine.',
      subtitle:
        'Live evaluation benchmarks, sparse matrix statistics, pairwise cosine similarity inspection, and step-by-step rating prediction math computed directly on the loaded CSV dataset.',
      closeImporter: 'Close CSV Importer',
      uploadCsvBtn: 'Upload Custom CSV Dataset',
      importerTitle: 'Import MovieLens-Compatible CSV Files',
      importerDesc:
        'Requires movies.csv (movieId, title, genres) and ratings.csv (userId, movieId, rating, timestamp). Uploading validates columns, deduplicates pairs, rebuilds the sparse similarity matrix, and re-runs the 80/20 evaluation pipeline.',
      datasetLabel: 'Dataset Label',
      moviesRequired: 'movies.csv (required)',
      ratingsRequired: 'ratings.csv (required)',
      tagsOptional: 'tags.csv (optional)',
      retraining: 'Validating & Retraining ML Engine...',
      loadAndEval: 'Load Dataset & Evaluate',
      matrixOverview: 'Dataset Matrix Overview',
      source: 'Source',
      demoSuffix: ' (DEMO fallback)',
      usersRows: 'Users (Rows)',
      moviesCols: 'Movies (Columns)',
      observedRatings: 'Observed Ratings',
      matrixSparsity: 'Matrix Sparsity',
      sparsityNote: (pct: string) =>
        `Because ${pct}% of user-item cells are unobserved, MovieGraph stores ratings in Compressed Sparse Row (CSR) and Compressed Sparse Column (CSC) typed arrays rather than dense matrices.`,
      ratingDistTitle: 'Rating Distribution',
      ratingDistSub: (mean: string) =>
        `Frequency across 0.5-star increments (mean ${mean} stars)`,
      evalTitle: 'Algorithm Evaluation & Comparison',
      evalSplitSub: (train: string, test: string, users: number) =>
        `Per-user stratified 80% train / 20% held-out test split (zero data leakage) · ${train} train / ${test} test ratings · ${users} ranked users`,
      evalComputing: 'Computing train/test metrics...',
      colModel: 'Model',
      colCoverage: 'Coverage',
      errChartTitle: 'Rating Prediction Error (Lower is better)',
      rankChartTitle: 'Top-10 Ranking Quality % (Higher is better)',
      rmseDesc:
        'Root Mean Squared Error and Mean Absolute Error measure how close predicted star ratings are to actual held-out test ratings (penalizing large errors more heavily under RMSE).',
      precDesc:
        'Evaluates Top-10 recommendation lists against held-out relevant movies (rating ≥ 3.5★): Precision measures the hit rate inside the top 10; Recall measures how many relevant items were recovered.',
      covTitle: 'Catalog Coverage',
      covDesc:
        'The percentage of distinct catalog movies recommended across evaluated users. Item-Based CF achieves broader personalization than popularity lists.',
      simExplorerTitle: 'Cosine Similarity Explorer',
      simExplorerSub:
        'Select any two movies to compute their exact sparse cosine similarity, shrinkage-adjusted neighbor weight, and shared user rating patterns.',
      movieA: 'Movie A',
      movieB: 'Movie B',
      searchMovieA: 'Search Movie A...',
      searchMovieB: 'Search Movie B...',
      rawCosine: 'Raw Cosine Similarity',
      shrinkageWeight: 'Shrinkage Weight',
      coRatingUsers: 'Co-Rating Users',
      pearsonShared: 'Pearson (Shared)',
      sharedPatternsTitle: 'Shared User Rating Patterns (up to 60 co-raters)',
      noSharedUsers: 'No users in the dataset rated both movies.',
      predExplorerTitle: 'Weighted Rating Prediction Explorer',
      predExplorerSub: (n: number) =>
        `Inspect how your saved taste profile (${n} ratings) predicts an estimated rating for any target movie using neighbor similarities and mean deviations.`,
      predSearchPlaceholder: 'Search any movie to inspect its predicted rating...',
      targetMovie: 'Target Movie',
      estimatedRating: 'Estimated Rating',
      yourMeanRating: 'Your Mean Rating',
      contributingTitle: 'Contributing Rated Movies & Similarity Weights',
      noPredOverlap:
        'No overlapping rated neighbors in your profile for this movie yet. Rate movies in the Taste Profile builder to inspect live collaborative weights.',
      colRatedMovie: 'Your Rated Movie',
      colYourRating: 'Your Rating',
      colCosine: 'Cosine Sim',
      colWeight: 'Weight',
      colWeightedDev: 'Weighted Dev.',
    },
  },
  ru: {
    nav: {
      discover: 'Обзор',
      recommendations: 'Рекомендации',
      universe: '3D-Вселенная',
      modelLab: 'Лаборатория ML',
      buildProfile: 'Создать профиль',
      profileCount: (n: number) => `Профиль (${n})`,
      openMenu: 'Открыть меню навигации',
      closeMenu: 'Закрыть меню навигации',
    },
    common: {
      languageLabel: 'Язык',
      catalog: 'Каталог',
      estRating: (val: string) => `Прогноз ${val} / 5`,
      yourRating: (val: string) => `Ваша оценка ${val}★`,
      ratingsShort: (n: number) => `${n} оц.`,
      matchPct: (pct: string) => `Схожесть ${pct}%`,
      avgAndCount: (avg: string, count: number) => `Средн. ${avg} · ${count} оц.`,
      inspect: 'Подробнее',
      open3DTitle: 'Открыть в 3D-Вселенной',
      starsLabel: 'Оценить фильм от 0.5 до 5.0 звёзд',
      removeRating: 'Удалить оценку',
      footerNote: 'MovieGraph · Коллаборативная фильтрация на реальных данных и 3D-граф сходства',
    },
    toasts: {
      rated: (title: string | undefined, rating: string) =>
        title
          ? `Фильму «${title}» поставлена оценка ${rating}★`
          : `Оценка ${rating}★ сохранена`,
      removed: 'Оценка удалена из профиля вкусов',
      connectError: 'Не удалось подключиться к серверу MovieGraph.',
      rateOneForGraph:
        'Сначала оцените хотя бы один фильм, чтобы построить ваш персональный граф вкусов.',
    },
    drawer: {
      dialogLabel: 'Информация о фильме',
      recordPrefix: 'Карточка фильма',
      close: 'Закрыть карточку фильма',
      loadError: 'Не удалось загрузить данные о фильме.',
      communityTags: 'Теги сообщества:',
      datasetAvg: 'Средняя в датасете',
      totalRatings: 'Всего оценок',
      bayesianScore: 'Байесовский балл',
      yourTasteRating: 'Ваша оценка вкуса',
      savedImmediate: 'Мгновенно сохраняется в гостевой профиль',
      baselineEstimate: 'Базовая оценка популярности',
      cfEstimate: 'Коллаборативный прогноз оценки',
      cfSummary: (mean: string, count: number) =>
        `Рассчитано методом Item-Based Коллаборативной фильтрации относительно вашей средней оценки ${mean} по ${count} похожим оценённым фильмам.`,
      fallbackNoRatings:
        'В профиле пока нет оценок; используется базовая байесовская модель популярности.',
      fallbackNoOverlap:
        'Нет пересечений по зрителям между этим фильмом и вашими оценёнными фильмами; используется базовая модель популярности.',
      influentialMovies: 'Повлиявшие фильмы из ваших оценок',
      similarMovies: 'Наиболее похожие фильмы (Cosine KNN)',
      centerIn3D: 'Сделать центром в 3D',
      noNeighbors: 'Недостаточно совместных оценок для этого фильма в датасете.',
      sharedRaters: (n: number) => `${n} общих зрителей`,
      explore3DBtn: 'Открыть окрестность в 3D',
      inspectMathBtn: 'Разобрать математику',
    },
    discover: {
      kickerPrefix: 'Item-Based Коллаборативная фильтрация',
      heroTitle: 'Ваш следующий любимый фильм скрыт в данных.',
      heroSubtitle:
        'Исследуйте вселенную кино, находите скрытые связи между фильмами и открывайте картины под ваш вкус.',
      primaryCta: 'Открыть 3D-Вселенную',
      secondaryCtaBuild: 'Создать профиль вкусов',
      secondaryCtaUpdate: (n: number) => `Изменить профиль (${n})`,
      topologyTitle: 'Топология косинусного сходства',
      sparseMatrix: 'Разреженная матрица',
      sparsityWord: 'разреженность',
      topologyCaption: 'Расстояние между узлами отражает косинусную близость',
      inspectLabLink: 'Открыть Лабораторию ML →',
      kpiMovies: 'Всего фильмов',
      kpiMoviesSub: 'Структурированный CSV-каталог',
      kpiRatings: 'Всего оценок',
      kpiRatingsSub: (avg: string) => `Средняя ${avg}★`,
      kpiUsers: 'Пользователей',
      kpiUsersSub: (med: number | string) => `Медиана ${med} оц./польз.`,
      kpiGenres: 'Уникальных жанров',
      kpiDemo: 'Активен ДЕМО-датасет',
      kpiVerified: 'Проверенные данные MovieLens',
      recsTitle: 'Рекомендации для вашего профиля вкусов',
      recsSub: (n: number) =>
        `Сгенерировано методом Item-Based Коллаборативной фильтрации по ${n} вашим оценкам`,
      viewAllRecs: 'Смотреть все 10 рекомендаций →',
      trendingTitle: 'Фильмы с наивысшим консенсусом в датасете',
      trendingSub: 'Ранжировано по байесовскому взвешенному рейтингу сообщества',
      recentTitle: 'Недавно изученные',
      recentSub: 'Фильмы, которые вы открывали в каталоге и 3D-Вселенной',
      recentEmpty:
        'Вы ещё не открывали карточки фильмов. Нажмите «Подробнее» у любого фильма выше или перейдите в 3D-Вселенную.',
    },
    onboarding: {
      title: 'Давайте узнаем ваши киновкусы.',
      subtitle:
        'Оцените несколько фильмов, чтобы наш ИИ понял ваши предпочтения. Каждая оценка сохраняется в гостевой профиль и напрямую используется алгоритмом.',
      readyTitle: 'Профиль готов к рекомендациям',
      minTitle: 'Минимум оценок для старта',
      ratedCounter: (n: number, min: number) => `${n} / ${min} оценено`,
      readyHint: 'Вы можете оценить ещё больше фильмов или уже перейти к рекомендациям.',
      needMoreHint: (rem: number) =>
        `Оцените ещё ${rem} фильм(ов), чтобы открыть персональные рекомендации.`,
      generateBtn: 'Получить рекомендации',
      searchPlaceholder: 'Поиск фильма по названию (напр. Inception, Matrix, Toy Story)...',
      allGenres: 'Все жанры',
      sortPopular: 'По числу оценок',
      sortRating: 'По рейтингу',
      sortTitle: 'По алфавиту A–Z',
      showingCount: (shown: number, total: string) =>
        `Показано ${shown} из ${total} найденных фильмов`,
      halfStarHint: 'Нажмите на половину звезды для шага 0.5',
      noMatches:
        'По вашему запросу фильмы не найдены. Очистите строку поиска или выберите «Все жанры».',
      savedTitle: 'Ваши сохранённые оценки',
      savedSub: 'Сохраняются в SQLite между обновлениями',
      savedEmpty:
        'Оцените минимум 5 фильмов слева. Выбирайте как любимые, так и не понравившиеся фильмы для точного расчёта отклонений.',
      viewRecsBtn: 'Перейти к рекомендациям',
      avgSuffix: (avg: string, count: number) => `${avg}★ средн. (${count} оц.)`,
    },
    recommendations: {
      title: 'Фильмы, подобранные под ваш вкус.',
      subtitle:
        'Прогнозируемые оценки рассчитаны по шкале 0.5–5.0 с помощью Item-Based Коллаборативной фильтрации и взвешенных отклонений — это прогноз балла, а не вероятность.',
      editRatings: (n: number) => `Изменить оценки (${n})`,
      viewUniverse: 'Открыть мою 3D-Вселенную',
      fallbackTitle: (n: number) =>
        `Показан базовый список популярности (${n} / 5 оценок сохранено)`,
      fallbackDesc:
        'Персональная Item-Based Коллаборативная фильтрация включается после 5 оценок. Пока показана базовая байесовская модель популярности.',
      rateMoreBtn: (n: number) => `Оценить ещё ${n} фильм(ов)`,
      genreLabel: 'Жанр:',
      minEstLabel: 'Мин. прогноз оценки:',
      any: 'Любой',
      sortPredicted: 'По прогнозу оценки',
      sortSimilarity: 'По силе сходства',
      emptyFiltered:
        'Ни одна рекомендация не подошла под выбранный жанр и порог прогноза.',
      resetFilters: 'Сбросить фильтры',
      baselineTag: 'Базовая популярность',
      cfTag: 'Коллаборативное совпадение',
      datasetAvgLine: (avg: string, count: number) =>
        `Средн. по датасету ${avg}★ (${count} оц.)`,
      estLabel: 'Прогноз оценки',
      simLabel: (pct: string) => `Сходство ${pct}%`,
      influencedBy: 'На основе ваших оценённых фильмов:',
      inspectDetails: 'Детали и похожие фильмы',
      explore3D: 'Открыть в 3D',
    },
    universe: {
      computing: 'Вычисляем 3D-галактику косинусного сходства...',
      retry: 'Повторить загрузку',
      initializing: 'Инициализация 3D-рендерера...',
      profileMode: 'Персональное созвездие вкусов',
      movieMode: 'Граф окрестности фильма',
      selectPrompt: 'Выберите узел фильма',
      switchTo3D: 'Включить 3D',
      switchTo2D: '2D-режим',
      nodePrefix: 'Узел',
      roleLabels: {
        center: 'центр',
        recommended: 'рекомендация',
        rated: 'оценён вами',
        similar: 'похожий',
        bridge: 'связующий',
      },
      datasetAvg: 'Средн. балл',
      ratings: 'Оценок',
      estMatch: 'Прогноз',
      simToCore: 'Сходство',
      rateMovie: 'Оценить этот фильм',
      setCenter: 'Сделать центром графа',
      topSimilar: 'Самые похожие фильмы (косинус)',
      loadingNeighbors: 'Загрузка соседей...',
      legendTitle: 'Визуальное кодирование вселенной',
      legendRulesTitle: 'Кольца узлов и геометрия',
      legendCyan: 'Голубой маяк: Выбранный / центральный фильм',
      legendAmber: 'Янтарное кольцо: Персональная рекомендация',
      legendViolet: 'Фиолетовое кольцо: Фильм, оценённый вами',
      legendNote:
        'Размер узла пропорционален log(числа оценок). Близость отражает косинусное сходство.',
      legendGenresTitle: 'Цвета жанров в текущем графе',
      showControls: 'Показать панель',
      hideControls: 'Скрыть панель',
      searchPlaceholder: 'Найти фильм для центра графа...',
      filterAll: 'Все',
      filterRec: 'Рекомендации',
      filterSim: 'Похожие',
      lines: 'Связи',
      focus: 'Фокус',
      myGraph: 'Мой граф',
      reset: 'Сброс',
      legend: 'Легенда',
    },
    modelLab: {
      title: 'Внутри движка рекомендаций.',
      subtitle:
        'Реальные метрики оценки качества, статистика разреженной матрицы, исследователь попарного косинусного сходства и пошаговая формула прогноза оценки на загруженном CSV-датасете.',
      closeImporter: 'Закрыть загрузчик CSV',
      uploadCsvBtn: 'Загрузить свой CSV-датасет',
      importerTitle: 'Импорт CSV-файлов формата MovieLens',
      importerDesc:
        'Требуются movies.csv (movieId, title, genres) и ratings.csv (userId, movieId, rating, timestamp). При загрузке проверяются колонки, удаляются дубликаты, перестраивается матрица сходства и заново запускается 80/20 оценка.',
      datasetLabel: 'Название датасета',
      moviesRequired: 'movies.csv (обязательно)',
      ratingsRequired: 'ratings.csv (обязательно)',
      tagsOptional: 'tags.csv (опционально)',
      retraining: 'Проверка и переобучение ML-движка...',
      loadAndEval: 'Загрузить и оценить модели',
      matrixOverview: 'Обзор матрицы датасета',
      source: 'Источник',
      demoSuffix: ' (ДЕМО-режим)',
      usersRows: 'Пользователи (строки)',
      moviesCols: 'Фильмы (столбцы)',
      observedRatings: 'Заполненные оценки',
      matrixSparsity: 'Разреженность матрицы',
      sparsityNote: (pct: string) =>
        `Поскольку ${pct}% ячеек матрицы не заполнено, MovieGraph хранит оценки в разреженных форматах CSR и CSC на базе типизированных массивов вместо плотных матриц.`,
      ratingDistTitle: 'Распределение оценок',
      ratingDistSub: (mean: string) =>
        `Частота оценок с шагом 0.5 звезды (среднее ${mean}★)`,
      evalTitle: 'Сравнение и оценка алгоритмов',
      evalSplitSub: (train: string, test: string, users: number) =>
        `Стратифицированное разбиение 80% train / 20% test по пользователям (без утечки данных) · ${train} обучающих / ${test} тестовых оценок · ${users} пользователей`,
      evalComputing: 'Вычисляем метрики train/test...',
      colModel: 'Модель',
      colCoverage: 'Покрытие',
      errChartTitle: 'Ошибка прогноза оценки (ниже — лучше)',
      rankChartTitle: 'Качество Top-10 ранжирования % (выше — лучше)',
      rmseDesc:
        'RMSE (корень из среднеквадратичной ошибки) и MAE (средняя абсолютная ошибка) показывают точность предсказания звёзд на отложенной тестовой выборке.',
      precDesc:
        'Оценивают Top-10 рекомендаций по релевантным отложенным фильмам (оценка ≥ 3.5★): Precision — доля попаданий в топ-10, Recall — доля найденных релевантных фильмов.',
      covTitle: 'Покрытие каталога (Coverage)',
      covDesc:
        'Процент уникальных фильмов каталога, попадающих в рекомендации пользователям. Item-Based CF обеспечивает гораздо более широкую персонализацию, чем списки популярности.',
      simExplorerTitle: 'Исследователь косинусного сходства',
      simExplorerSub:
        'Выберите любые два фильма, чтобы вычислить их точное разреженное косинусное сходство, усадочный вес и общие паттерны оценок зрителей.',
      movieA: 'Фильм A',
      movieB: 'Фильм B',
      searchMovieA: 'Поиск фильма A...',
      searchMovieB: 'Поиск фильма B...',
      rawCosine: 'Чистое косинусное сходство',
      shrinkageWeight: 'Вес с усадкой (Shrinkage)',
      coRatingUsers: 'Общие зрители',
      pearsonShared: 'Корреляция Пирсона',
      sharedPatternsTitle: 'Паттерны совместных оценок (до 60 общих зрителей)',
      noSharedUsers: 'В датасете нет пользователей, оценивших оба фильма.',
      predExplorerTitle: 'Калькулятор прогноза оценки',
      predExplorerSub: (n: number) =>
        `Изучите, как ваш профиль вкусов (${n} оценок) прогнозирует рейтинг выбранного фильма с помощью весов сходства и отклонений от среднего.`,
      predSearchPlaceholder: 'Найдите любой фильм для разбора прогноза...',
      targetMovie: 'Целевой фильм',
      estimatedRating: 'Прогноз оценки',
      yourMeanRating: 'Ваша средняя оценка',
      contributingTitle: 'Учтённые оценки и веса сходства',
      noPredOverlap:
        'В вашем профиле пока нет оценённых соседей для этого фильма. Поставьте оценки в профиле вкусов, чтобы увидеть расчёт весов.',
      colRatedMovie: 'Ваш оценённый фильм',
      colYourRating: 'Ваша оценка',
      colCosine: 'Косинус',
      colWeight: 'Вес',
      colWeightedDev: 'Взвеш. откл.',
    },
  },
} as const;
