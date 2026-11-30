import type {
  DatasetStats,
  EvaluationReport,
  MovieDetail,
  MovieGraphPayload,
  MovieSummary,
  PredictionBreakdown,
  RecommendationsResponse,
  SimilarityComparison,
  UserRatedMovie,
} from '../types/moviegraph';

const PROFILE_STORAGE_KEY = 'moviegraph_guest_profile_id';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error) message = errBody.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export async function ensureGuestProfileId(): Promise<string> {
  const cached = localStorage.getItem(PROFILE_STORAGE_KEY);
  const created = await requestJson<{ id: string }>('/api/profile', {
    method: 'POST',
    body: JSON.stringify(cached ? { profileId: cached } : {}),
  });
  localStorage.setItem(PROFILE_STORAGE_KEY, created.id);
  return created.id;
}

export function getCachedProfileId(): string | null {
  return localStorage.getItem(PROFILE_STORAGE_KEY);
}

export function fetchDatasetStats(): Promise<DatasetStats> {
  return requestJson<DatasetStats>('/api/dataset/stats');
}

export function uploadDatasetCsvs(payload: {
  moviesCsv: string;
  ratingsCsv: string;
  tagsCsv?: string;
  datasetName?: string;
}): Promise<{ stats: DatasetStats; evaluation: EvaluationReport }> {
  return requestJson('/api/dataset/upload', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchTrendingMovies(limit = 12, genre = 'All'): Promise<{ items: MovieSummary[] }> {
  const params = new URLSearchParams({ limit: String(limit), genre });
  return requestJson(`/api/movies/trending?${params.toString()}`);
}

export function searchMovies(params: {
  q?: string;
  genre?: string;
  sort?: string;
  limit?: number;
  offset?: number;
}): Promise<{ total: number; limit: number; offset: number; items: MovieSummary[] }> {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.genre) sp.set('genre', params.genre);
  if (params.sort) sp.set('sort', params.sort);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  return requestJson(`/api/movies/search?${sp.toString()}`);
}

export function fetchMovieDetail(movieId: number): Promise<MovieDetail> {
  return requestJson(`/api/movies/${movieId}`);
}

export function fetchUserRatings(
  profileId: string
): Promise<{ profileId: string; count: number; ratings: UserRatedMovie[] }> {
  return requestJson(`/api/profile/${encodeURIComponent(profileId)}/ratings`);
}

export function saveUserRatings(
  profileId: string,
  ratings: Array<{ movieId: number; rating: number }>,
  preferredGenres?: string[]
): Promise<{ profileId: string; count: number }> {
  return requestJson(`/api/profile/${encodeURIComponent(profileId)}/ratings`, {
    method: 'POST',
    body: JSON.stringify({ ratings, preferredGenres }),
  });
}

export function removeUserRating(
  profileId: string,
  movieId: number
): Promise<{ profileId: string; count: number }> {
  return requestJson(
    `/api/profile/${encodeURIComponent(profileId)}/ratings/${movieId}`,
    { method: 'DELETE' }
  );
}

export function recordMovieExplored(profileId: string, movieId: number): Promise<void> {
  return requestJson(`/api/profile/${encodeURIComponent(profileId)}/explored`, {
    method: 'POST',
    body: JSON.stringify({ movieId }),
  });
}

export function fetchRecentlyExplored(
  profileId: string
): Promise<{ items: MovieSummary[] }> {
  return requestJson(`/api/profile/${encodeURIComponent(profileId)}/explored`);
}

export function fetchRecommendations(
  profileId: string,
  options?: { genre?: string; minRating?: number; sortBy?: 'predicted' | 'similarity'; limit?: number }
): Promise<RecommendationsResponse> {
  const sp = new URLSearchParams();
  if (options?.genre) sp.set('genre', options.genre);
  if (options?.minRating !== undefined) sp.set('minRating', String(options.minRating));
  if (options?.sortBy) sp.set('sortBy', options.sortBy);
  if (options?.limit !== undefined) sp.set('limit', String(options.limit));
  return requestJson(`/api/recommendations/${encodeURIComponent(profileId)}?${sp.toString()}`);
}

export function fetchUniverseGraph(params: {
  movieId?: number;
  profileId?: string;
  mode?: 'movie' | 'profile';
}): Promise<MovieGraphPayload> {
  const sp = new URLSearchParams();
  if (params.movieId) sp.set('movie_id', String(params.movieId));
  if (params.profileId) sp.set('profile_id', params.profileId);
  if (params.mode) sp.set('mode', params.mode);
  return requestJson(`/api/graph?${sp.toString()}`);
}

export function fetchModelMetrics(): Promise<EvaluationReport> {
  return requestJson('/api/model/metrics');
}

export function fetchMovieSimilarity(
  movieId1: number,
  movieId2: number
): Promise<SimilarityComparison> {
  const sp = new URLSearchParams({
    movie_id1: String(movieId1),
    movie_id2: String(movieId2),
  });
  return requestJson(`/api/model/similarity?${sp.toString()}`);
}

export function fetchPredictionBreakdown(
  profileId: string,
  movieId: number
): Promise<PredictionBreakdown> {
  const sp = new URLSearchParams({
    profile_id: profileId,
    movie_id: String(movieId),
  });
  return requestJson(`/api/model/prediction?${sp.toString()}`);
}
