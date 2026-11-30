export interface GenreCount {
  genre: string;
  count: number;
}

export interface RatingDistributionBin {
  rating: number;
  label: string;
  count: number;
}

export interface DatasetStats {
  datasetName: string;
  isDemo: boolean;
  totalMovies: number;
  totalRatings: number;
  totalUsers: number;
  totalGenres: number;
  totalTags: number;
  sparsity: number;
  avgRating: number;
  medianRatingsPerUser: number;
  medianRatingsPerMovie: number;
  skippedInvalidRows: number;
  deduplicatedRatings: number;
  genres: GenreCount[];
  ratingDistribution: RatingDistributionBin[];
  loadedAt: string;
}

export interface MovieSummary {
  movieId: number;
  title: string;
  cleanTitle: string;
  year: number | null;
  genres: string[];
  avgRating: number;
  ratingCount: number;
  bayesianScore?: number;
  tags?: string[];
}

export interface SimilarMovieItem extends MovieSummary {
  similarity: number;
  rawCosine: number;
  coRatedCount: number;
}

export interface MovieDetail extends MovieSummary {
  bayesianScore: number;
  tags: string[];
  similarMovies: SimilarMovieItem[];
}

export interface UserRatedMovie extends MovieSummary {
  rating: number;
  createdAt: string;
}

export interface ContributingMovie {
  movieId: number;
  title: string;
  genres: string[];
  userRating: number;
  similarity: number;
  rawCosine: number;
  coRatedCount: number;
  contributionWeight: number;
}

export interface RecommendationItem extends MovieSummary {
  estimatedRating: number;
  similarityScore: number;
  isFallback: boolean;
  explanation: string;
  contributingMovies: ContributingMovie[];
  tags: string[];
}

export interface RecommendationsResponse {
  profileId: string;
  ratedCount: number;
  requiresMoreRatings: boolean;
  userMeanRating: number | null;
  recommendations: RecommendationItem[];
}

export interface ModelMetricsEntry {
  modelId: 'popularity' | 'item_cf' | 'svd';
  name: string;
  description: string;
  rmse: number;
  mae: number;
  precisionAt10: number;
  recallAt10: number;
  coverage: number;
  trainTimeMs: number;
}

export interface EvaluationReport {
  splitMethod: string;
  trainRatingsCount: number;
  testRatingsCount: number;
  evaluatedUsersCount: number;
  relevanceThreshold: number;
  k: number;
  models: ModelMetricsEntry[];
  computedAt: string;
}

export interface SimilarityComparison {
  movie1: {
    movieId: number;
    title: string;
    genres: string[];
    avgRating: number;
    ratingCount: number;
  };
  movie2: {
    movieId: number;
    title: string;
    genres: string[];
    avgRating: number;
    ratingCount: number;
  };
  rawCosineSimilarity: number;
  shrinkageSimilarity: number;
  pearsonCorrelation: number | null;
  coRatedUserCount: number;
  sharedPatterns: Array<{
    userId: number;
    rating1: number;
    rating2: number;
  }>;
}

export interface PredictionBreakdown {
  movieId: number;
  title: string;
  genres: string[];
  datasetAvgRating: number;
  datasetRatingCount: number;
  userMeanRating: number;
  userRatingsCount: number;
  estimatedRating: number;
  rawPredictedBeforeClamp: number;
  isFallback: boolean;
  fallbackReason?: string;
  formulaSummary: string;
  neighborsUsed: ContributingMovie[];
}

export interface GraphNode {
  id: number;
  title: string;
  cleanTitle: string;
  year: number | null;
  genres: string[];
  primaryGenre: string;
  avgRating: number;
  ratingCount: number;
  x: number;
  y: number;
  z: number;
  role: 'center' | 'recommended' | 'rated' | 'similar' | 'bridge';
  similarityToCenter: number;
  estimatedRating?: number;
  userRating?: number;
  nodeSize: number;
}

export interface GraphEdge {
  source: number;
  target: number;
  similarity: number;
  coRatedCount: number;
  isRecommendationEdge: boolean;
}

export interface MovieGraphPayload {
  centerMovieId: number;
  mode: 'movie' | 'profile';
  nodes: GraphNode[];
  edges: GraphEdge[];
  genreLegend: Array<{ genre: string; color: string; count: number }>;
}
