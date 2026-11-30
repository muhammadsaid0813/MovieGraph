import express, { type Request, type Response } from 'express';
import type { MovieGraphDatabase } from '../db/sqlite.ts';
import { buildMovieUniverseGraph } from '../ml/graphBuilder.ts';
import type { MLService } from '../ml/service.ts';

function parsePositiveInt(val: unknown): number | null {
  if (typeof val !== 'string' && typeof val !== 'number') return null;
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export function createApiRouter(ml: MLService, db: MovieGraphDatabase): express.Router {
  const router = express.Router();

  router.get('/health', (_req: Request, res: Response) => {
    const stats = ml.getStats();
    res.json({
      status: 'ok',
      datasetName: stats.datasetName,
      isDemo: stats.isDemo,
      totalMovies: stats.totalMovies,
      totalRatings: stats.totalRatings,
    });
  });

  router.get('/dataset/stats', (_req: Request, res: Response) => {
    res.json(ml.getStats());
  });

  router.post('/dataset/upload', (req: Request, res: Response) => {
    try {
      const { moviesCsv, ratingsCsv, tagsCsv, datasetName } = req.body ?? {};
      if (typeof moviesCsv !== 'string' || typeof ratingsCsv !== 'string') {
        res.status(400).json({
          error: 'Both moviesCsv and ratingsCsv text payloads are required.',
        });
        return;
      }

      const result = ml.reloadFromCsvStrings({
        moviesCsv,
        ratingsCsv,
        tagsCsv: typeof tagsCsv === 'string' ? tagsCsv : undefined,
        datasetName:
          typeof datasetName === 'string' && datasetName.trim()
            ? datasetName.trim().slice(0, 80)
            : 'Custom Uploaded Dataset',
      });

      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to parse uploaded CSV dataset.';
      res.status(400).json({ error: message });
    }
  });

  router.get('/movies/trending', (req: Request, res: Response) => {
    const engine = ml.getEngine();
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
    const genre =
      typeof req.query.genre === 'string' && req.query.genre !== 'All'
        ? req.query.genre
        : null;

    const items = [];
    for (const mIdx of engine.popularOrder) {
      const mv = engine.movies[mIdx];
      if (genre && !mv.genres.includes(genre)) continue;
      if (engine.movieCount[mIdx] < 10 && engine.movies.length > 50) continue;
      items.push({
        movieId: mv.movieId,
        title: mv.title,
        cleanTitle: mv.cleanTitle,
        year: mv.year,
        genres: mv.genres,
        avgRating: Number(engine.movieMean[mIdx].toFixed(2)),
        ratingCount: engine.movieCount[mIdx],
        bayesianScore: Number(engine.movieBayesianScore[mIdx].toFixed(2)),
        tags: engine.tagsByMovie.get(mv.movieId) ?? [],
      });
      if (items.length >= limit) break;
    }

    res.json({ items });
  });

  router.get('/movies/search', (req: Request, res: Response) => {
    const engine = ml.getEngine();
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const genre =
      typeof req.query.genre === 'string' && req.query.genre !== 'All'
        ? req.query.genre
        : null;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    const matchedIndices: number[] = [];
    for (let i = 0; i < engine.movies.length; i++) {
      const mv = engine.movies[i];
      if (genre && !mv.genres.includes(genre)) continue;
      if (q && !mv.title.toLowerCase().includes(q)) continue;
      matchedIndices.push(i);
    }

    matchedIndices.sort((a, b) => {
      if (sort === 'title') {
        return engine.movies[a].cleanTitle.localeCompare(engine.movies[b].cleanTitle);
      }
      if (sort === 'rating') {
        const diff = engine.movieBayesianScore[b] - engine.movieBayesianScore[a];
        if (Math.abs(diff) > 1e-4) return diff;
        return engine.movieCount[b] - engine.movieCount[a];
      }
      // default: most popular / most rated (with title match prefix boost if searching)
      if (q) {
        const aStarts = engine.movies[a].cleanTitle.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = engine.movies[b].cleanTitle.toLowerCase().startsWith(q) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
      }
      const countDiff = engine.movieCount[b] - engine.movieCount[a];
      if (countDiff !== 0) return countDiff;
      return engine.movieBayesianScore[b] - engine.movieBayesianScore[a];
    });

    const page = matchedIndices.slice(offset, offset + limit).map((mIdx) => {
      const mv = engine.movies[mIdx];
      return {
        movieId: mv.movieId,
        title: mv.title,
        cleanTitle: mv.cleanTitle,
        year: mv.year,
        genres: mv.genres,
        avgRating: Number(engine.movieMean[mIdx].toFixed(2)),
        ratingCount: engine.movieCount[mIdx],
        tags: engine.tagsByMovie.get(mv.movieId) ?? [],
      };
    });

    res.json({
      total: matchedIndices.length,
      limit,
      offset,
      items: page,
    });
  });

  router.get('/movies/:movieId', (req: Request, res: Response) => {
    const movieId = parsePositiveInt(req.params.movieId);
    if (!movieId) {
      res.status(400).json({ error: 'Invalid movieId parameter.' });
      return;
    }

    const engine = ml.getEngine();
    const mIdx = engine.movieIndexById.get(movieId);
    if (mIdx === undefined) {
      res.status(404).json({ error: 'Movie not found in loaded dataset.' });
      return;
    }

    const mv = engine.movies[mIdx];
    const similar = engine.getSimilarMovies(movieId, 12);

    res.json({
      movieId: mv.movieId,
      title: mv.title,
      cleanTitle: mv.cleanTitle,
      year: mv.year,
      genres: mv.genres,
      avgRating: Number(engine.movieMean[mIdx].toFixed(2)),
      ratingCount: engine.movieCount[mIdx],
      bayesianScore: Number(engine.movieBayesianScore[mIdx].toFixed(2)),
      tags: engine.tagsByMovie.get(mv.movieId) ?? [],
      similarMovies: similar,
    });
  });

  router.post('/profile', (req: Request, res: Response) => {
    const requestedId =
      typeof req.body?.profileId === 'string' ? req.body.profileId : undefined;
    const profile = db.createProfile(requestedId);
    const ratings = db.getRatings(profile.id);
    res.status(201).json({
      ...profile,
      ratingsCount: ratings.length,
    });
  });

  router.get('/profile/:profileId/ratings', (req: Request, res: Response) => {
    const { profileId } = req.params;
    if (!profileId || profileId.length < 4) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }

    db.ensureProfileExists(profileId);
    const engine = ml.getEngine();
    const stored = db.getRatings(profileId);

    const enriched = stored
      .map((r) => {
        const mIdx = engine.movieIndexById.get(r.movieId);
        if (mIdx === undefined) return null;
        const mv = engine.movies[mIdx];
        return {
          movieId: mv.movieId,
          title: mv.title,
          cleanTitle: mv.cleanTitle,
          year: mv.year,
          genres: mv.genres,
          rating: r.rating,
          avgRating: Number(engine.movieMean[mIdx].toFixed(2)),
          ratingCount: engine.movieCount[mIdx],
          createdAt: r.createdAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    res.json({
      profileId,
      count: enriched.length,
      ratings: enriched,
    });
  });

  router.post('/profile/:profileId/ratings', (req: Request, res: Response) => {
    const { profileId } = req.params;
    if (!profileId || profileId.length < 4) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }

    const engine = ml.getEngine();
    const rawItems = Array.isArray(req.body?.ratings)
      ? req.body.ratings
      : req.body?.movieId !== undefined
        ? [{ movieId: req.body.movieId, rating: req.body.rating }]
        : null;

    if (!rawItems || rawItems.length === 0) {
      res.status(400).json({ error: 'Provide one or more { movieId, rating } items.' });
      return;
    }

    const validated: Array<{ movieId: number; rating: number }> = [];
    for (const item of rawItems) {
      const movieId = parsePositiveInt(item?.movieId);
      const rating = Number(item?.rating);
      if (
        !movieId ||
        !engine.movieIndexById.has(movieId) ||
        !Number.isFinite(rating) ||
        rating < 0.5 ||
        rating > 5.0 ||
        Math.abs(rating * 2 - Math.round(rating * 2)) > 1e-6
      ) {
        res.status(400).json({
          error:
            'Each rating must reference a valid movieId and use 0.5-star increments between 0.5 and 5.0.',
        });
        return;
      }
      validated.push({ movieId, rating: Math.round(rating * 2) / 2 });
    }

    const preferredGenres = Array.isArray(req.body?.preferredGenres)
      ? req.body.preferredGenres.filter((g: unknown) => typeof g === 'string')
      : undefined;

    const updated = db.upsertRatings(profileId, validated, preferredGenres);
    res.json({
      profileId,
      count: updated.length,
      ratings: updated,
    });
  });

  router.delete('/profile/:profileId/ratings/:movieId', (req: Request, res: Response) => {
    const { profileId } = req.params;
    const movieId = parsePositiveInt(req.params.movieId);
    if (!profileId || !movieId) {
      res.status(400).json({ error: 'Invalid profileId or movieId.' });
      return;
    }
    db.deleteRating(profileId, movieId);
    const remaining = db.getRatings(profileId);
    res.json({ profileId, count: remaining.length });
  });

  router.post('/profile/:profileId/explored', (req: Request, res: Response) => {
    const { profileId } = req.params;
    const movieId = parsePositiveInt(req.body?.movieId);
    if (!profileId || !movieId || !ml.getEngine().movieIndexById.has(movieId)) {
      res.status(400).json({ error: 'Invalid profileId or movieId.' });
      return;
    }
    db.recordExplored(profileId, movieId);
    res.json({ status: 'recorded' });
  });

  router.get('/profile/:profileId/explored', (req: Request, res: Response) => {
    const { profileId } = req.params;
    const engine = ml.getEngine();
    const movieIds = db.getRecentlyExplored(profileId, 8);
    const items = movieIds
      .map((id) => {
        const idx = engine.movieIndexById.get(id);
        if (idx === undefined) return null;
        const mv = engine.movies[idx];
        return {
          movieId: mv.movieId,
          title: mv.title,
          cleanTitle: mv.cleanTitle,
          year: mv.year,
          genres: mv.genres,
          avgRating: Number(engine.movieMean[idx].toFixed(2)),
          ratingCount: engine.movieCount[idx],
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    res.json({ items });
  });

  router.get('/recommendations/:profileId', (req: Request, res: Response) => {
    const { profileId } = req.params;
    if (!profileId || profileId.length < 4) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }

    db.ensureProfileExists(profileId);
    const stored = db.getRatings(profileId);
    const engine = ml.getEngine();

    const genre = typeof req.query.genre === 'string' ? req.query.genre : 'All';
    const minRating = Number(req.query.minRating) || 0;
    const sortBy = req.query.sortBy === 'similarity' ? 'similarity' : 'predicted';
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 10));

    const userInputs = stored.map((r) => ({ movieId: r.movieId, rating: r.rating }));
    const recommendations = engine.recommendForProfile(userInputs, {
      limit,
      genre,
      minRating,
      sortBy,
    });

    const userMean =
      userInputs.length > 0
        ? Number(
            (
              userInputs.reduce((acc, r) => acc + r.rating, 0) / userInputs.length
            ).toFixed(2)
          )
        : null;

    res.json({
      profileId,
      ratedCount: userInputs.length,
      requiresMoreRatings: userInputs.length < 5,
      userMeanRating: userMean,
      recommendations,
    });
  });

  router.get('/graph', (req: Request, res: Response) => {
    const engine = ml.getEngine();
    const movieId = req.query.movie_id ? parsePositiveInt(req.query.movie_id) : null;
    const profileId =
      typeof req.query.profile_id === 'string' ? req.query.profile_id : null;
    const mode = req.query.mode === 'profile' ? 'profile' : req.query.mode === 'movie' ? 'movie' : undefined;

    const stored = profileId ? db.getRatings(profileId) : [];
    const userRatings = stored.map((r) => ({ movieId: r.movieId, rating: r.rating }));

    const graph = buildMovieUniverseGraph({
      engine,
      movieId: movieId ?? undefined,
      userRatings,
      mode,
    });

    res.json(graph);
  });

  router.get('/model/metrics', (_req: Request, res: Response) => {
    res.json(ml.getEvaluation());
  });

  router.get('/model/similarity', (req: Request, res: Response) => {
    const movieId1 = parsePositiveInt(req.query.movie_id1);
    const movieId2 = parsePositiveInt(req.query.movie_id2);
    if (!movieId1 || !movieId2) {
      res.status(400).json({ error: 'Valid movie_id1 and movie_id2 are required.' });
      return;
    }

    const result = ml.getEngine().getPairSimilarity(movieId1, movieId2);
    if (!result) {
      res.status(404).json({ error: 'One or both movie IDs were not found in dataset.' });
      return;
    }

    res.json(result);
  });

  router.get('/model/prediction', (req: Request, res: Response) => {
    const profileId =
      typeof req.query.profile_id === 'string' ? req.query.profile_id : '';
    const movieId = parsePositiveInt(req.query.movie_id);

    if (!movieId) {
      res.status(400).json({ error: 'Valid movie_id is required.' });
      return;
    }

    const stored = profileId ? db.getRatings(profileId) : [];
    const userInputs = stored.map((r) => ({ movieId: r.movieId, rating: r.rating }));
    const breakdown = ml.getEngine().predictForGuestProfile(userInputs, movieId);

    if (!breakdown) {
      res.status(404).json({ error: 'Movie not found in dataset.' });
      return;
    }

    res.json(breakdown);
  });

  return router;
}
