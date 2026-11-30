import type {
  ContributingMovie,
  ParsedDataset,
  PredictionBreakdown,
  RawMovie,
  RawRating,
  RecommendationItem,
  SimilarMovieItem,
  SimilarityComparison,
} from './types.ts';

export interface NeighborEntry {
  movieIdx: number;
  sim: number;
  rawCosine: number;
  coRatedCount: number;
}

export interface UserRatingInput {
  movieId: number;
  rating: number;
}

export class ItemBasedCFEngine {
  public readonly movies: RawMovie[];
  public readonly movieIndexById: Map<number, number>;
  public readonly userIndexById: Map<number, number>;
  public readonly userIds: number[];
  public readonly tagsByMovie: Map<number, string[]>;

  // Sparse CSC (movie -> users)
  public readonly movieUserIdx: Int32Array[];
  public readonly movieRatings: Float64Array[];
  public readonly movieNorm: Float64Array;
  public readonly movieCount: Int32Array;
  public readonly movieMean: Float64Array;
  public readonly movieBayesianScore: Float64Array;

  // Sparse CSR (user -> movies)
  public readonly userMovieIdx: Int32Array[];
  public readonly userRatings: Float64Array[];
  public readonly userMean: Float64Array;

  public readonly globalMean: number;
  public readonly topKNeighbors: NeighborEntry[][];
  public readonly popularOrder: number[];

  private readonly kNeighbors: number;
  private readonly shrinkageBeta: number;

  constructor(
    movies: RawMovie[],
    ratings: RawRating[],
    tagsByMovie: Map<number, string[]>,
    options?: { kNeighbors?: number; shrinkageBeta?: number; precomputeAllNeighbors?: boolean }
  ) {
    this.kNeighbors = options?.kNeighbors ?? 40;
    this.shrinkageBeta = options?.shrinkageBeta ?? 5;
    this.movies = movies;
    this.tagsByMovie = tagsByMovie;
    this.movieIndexById = new Map();
    movies.forEach((m, idx) => this.movieIndexById.set(m.movieId, idx));

    const userIdsSet = new Set<number>();
    for (const r of ratings) {
      userIdsSet.add(r.userId);
    }
    this.userIds = Array.from(userIdsSet).sort((a, b) => a - b);
    this.userIndexById = new Map();
    this.userIds.forEach((id, idx) => this.userIndexById.set(id, idx));

    const numMovies = movies.length;
    const numUsers = this.userIds.length;

    // Temporary buckets for CSR / CSC construction
    const userBuckets: Array<Array<{ mIdx: number; rating: number }>> = Array.from(
      { length: numUsers },
      () => []
    );
    const movieBuckets: Array<Array<{ uIdx: number; rating: number }>> = Array.from(
      { length: numMovies },
      () => []
    );

    let totalSum = 0;
    let totalCount = 0;

    for (const r of ratings) {
      const mIdx = this.movieIndexById.get(r.movieId);
      const uIdx = this.userIndexById.get(r.userId);
      if (mIdx === undefined || uIdx === undefined) continue;
      userBuckets[uIdx].push({ mIdx, rating: r.rating });
      movieBuckets[mIdx].push({ uIdx, rating: r.rating });
      totalSum += r.rating;
      totalCount++;
    }

    this.globalMean = totalCount > 0 ? totalSum / totalCount : 3.5;

    // Build CSR for users
    this.userMovieIdx = new Array(numUsers);
    this.userRatings = new Array(numUsers);
    this.userMean = new Float64Array(numUsers);

    for (let u = 0; u < numUsers; u++) {
      const bucket = userBuckets[u];
      bucket.sort((a, b) => a.mIdx - b.mIdx);
      const mArr = new Int32Array(bucket.length);
      const rArr = new Float64Array(bucket.length);
      let sum = 0;
      for (let i = 0; i < bucket.length; i++) {
        mArr[i] = bucket[i].mIdx;
        rArr[i] = bucket[i].rating;
        sum += bucket[i].rating;
      }
      this.userMovieIdx[u] = mArr;
      this.userRatings[u] = rArr;
      this.userMean[u] = bucket.length > 0 ? sum / bucket.length : this.globalMean;
    }

    // Build CSC for movies
    this.movieUserIdx = new Array(numMovies);
    this.movieRatings = new Array(numMovies);
    this.movieNorm = new Float64Array(numMovies);
    this.movieCount = new Int32Array(numMovies);
    this.movieMean = new Float64Array(numMovies);
    this.movieBayesianScore = new Float64Array(numMovies);

    const bayesianM = 25;
    for (let m = 0; m < numMovies; m++) {
      const bucket = movieBuckets[m];
      bucket.sort((a, b) => a.uIdx - b.uIdx);
      const uArr = new Int32Array(bucket.length);
      const rArr = new Float64Array(bucket.length);
      let sum = 0;
      let normSq = 0;
      for (let i = 0; i < bucket.length; i++) {
        uArr[i] = bucket[i].uIdx;
        rArr[i] = bucket[i].rating;
        sum += bucket[i].rating;
        normSq += bucket[i].rating * bucket[i].rating;
      }
      this.movieUserIdx[m] = uArr;
      this.movieRatings[m] = rArr;
      this.movieCount[m] = bucket.length;
      this.movieNorm[m] = Math.sqrt(normSq);
      this.movieMean[m] = bucket.length > 0 ? sum / bucket.length : this.globalMean;
      this.movieBayesianScore[m] =
        (sum + bayesianM * this.globalMean) / (bucket.length + bayesianM);
    }

    // Precompute popularity order (sorted by Bayesian weighted score, breaking ties by rating count)
    this.popularOrder = Array.from({ length: numMovies }, (_, i) => i).sort((a, b) => {
      if (this.movieCount[a] === 0 && this.movieCount[b] === 0) return 0;
      if (this.movieCount[a] === 0) return 1;
      if (this.movieCount[b] === 0) return -1;
      const diff = this.movieBayesianScore[b] - this.movieBayesianScore[a];
      if (Math.abs(diff) > 1e-6) return diff;
      return this.movieCount[b] - this.movieCount[a];
    });

    this.topKNeighbors = Array.from({ length: numMovies }, () => []);
    if (options?.precomputeAllNeighbors !== false) {
      this.precomputeAllTopKNeighbors();
    }
  }

  public static fromDataset(dataset: ParsedDataset): ItemBasedCFEngine {
    return new ItemBasedCFEngine(dataset.movies, dataset.ratings, dataset.tagsByMovie);
  }

  private precomputeAllTopKNeighbors(): void {
    const numMovies = this.movies.length;
    const dotAcc = new Float64Array(numMovies);
    const coAcc = new Int32Array(numMovies);
    const touched: number[] = [];

    for (let m1 = 0; m1 < numMovies; m1++) {
      const norm1 = this.movieNorm[m1];
      if (norm1 === 0) continue;

      const uIdxArr = this.movieUserIdx[m1];
      const r1Arr = this.movieRatings[m1];
      touched.length = 0;

      for (let i = 0; i < uIdxArr.length; i++) {
        const u = uIdxArr[i];
        const r1 = r1Arr[i];
        const uMovies = this.userMovieIdx[u];
        const uRatings = this.userRatings[u];

        for (let j = 0; j < uMovies.length; j++) {
          const m2 = uMovies[j];
          if (m2 === m1) continue;
          if (coAcc[m2] === 0) {
            touched.push(m2);
          }
          dotAcc[m2] += r1 * uRatings[j];
          coAcc[m2] += 1;
        }
      }

      const candidates: NeighborEntry[] = [];
      for (let t = 0; t < touched.length; t++) {
        const m2 = touched[t];
        const dot = dotAcc[m2];
        const co = coAcc[m2];
        dotAcc[m2] = 0;
        coAcc[m2] = 0;

        const norm2 = this.movieNorm[m2];
        if (norm2 === 0 || co === 0) continue;

        const rawCosine = dot / (norm1 * norm2);
        const shrinkage = co / (co + this.shrinkageBeta);
        const sim = rawCosine * shrinkage;

        if (sim > 0.01) {
          candidates.push({
            movieIdx: m2,
            sim,
            rawCosine,
            coRatedCount: co,
          });
        }
      }

      if (candidates.length > this.kNeighbors) {
        candidates.sort((a, b) => b.sim - a.sim);
        candidates.length = this.kNeighbors;
      } else {
        candidates.sort((a, b) => b.sim - a.sim);
      }

      this.topKNeighbors[m1] = candidates;
    }
  }

  /**
   * Computes exact sparse cosine similarity between any two movie indices.
   */
  public computePairSimilarityByIdx(
    m1: number,
    m2: number
  ): {
    rawCosine: number;
    shrinkageSim: number;
    coRatedCount: number;
    pearson: number | null;
    sharedPatterns: Array<{ userId: number; rating1: number; rating2: number }>;
  } {
    if (m1 === m2) {
      return {
        rawCosine: 1,
        shrinkageSim: 1,
        coRatedCount: this.movieCount[m1],
        pearson: 1,
        sharedPatterns: [],
      };
    }

    const norm1 = this.movieNorm[m1];
    const norm2 = this.movieNorm[m2];
    if (norm1 === 0 || norm2 === 0) {
      return {
        rawCosine: 0,
        shrinkageSim: 0,
        coRatedCount: 0,
        pearson: null,
        sharedPatterns: [],
      };
    }

    const u1 = this.movieUserIdx[m1];
    const r1 = this.movieRatings[m1];
    const u2 = this.movieUserIdx[m2];
    const r2 = this.movieRatings[m2];

    let i = 0;
    let j = 0;
    let dot = 0;
    let co = 0;
    const shared: Array<{ userId: number; rating1: number; rating2: number }> = [];

    while (i < u1.length && j < u2.length) {
      if (u1[i] === u2[j]) {
        dot += r1[i] * r2[j];
        co++;
        shared.push({
          userId: this.userIds[u1[i]],
          rating1: r1[i],
          rating2: r2[j],
        });
        i++;
        j++;
      } else if (u1[i] < u2[j]) {
        i++;
      } else {
        j++;
      }
    }

    const rawCosine = co > 0 ? dot / (norm1 * norm2) : 0;
    const shrinkageSim = co > 0 ? rawCosine * (co / (co + this.shrinkageBeta)) : 0;

    let pearson: number | null = null;
    if (co >= 2) {
      let mean1 = 0;
      let mean2 = 0;
      for (const s of shared) {
        mean1 += s.rating1;
        mean2 += s.rating2;
      }
      mean1 /= co;
      mean2 /= co;

      let num = 0;
      let den1 = 0;
      let den2 = 0;
      for (const s of shared) {
        const d1 = s.rating1 - mean1;
        const d2 = s.rating2 - mean2;
        num += d1 * d2;
        den1 += d1 * d1;
        den2 += d2 * d2;
      }
      const denom = Math.sqrt(den1) * Math.sqrt(den2);
      pearson = denom > 1e-9 ? num / denom : 0;
    }

    return {
      rawCosine,
      shrinkageSim,
      coRatedCount: co,
      pearson,
      sharedPatterns: shared.slice(0, 60),
    };
  }

  public getPairSimilarity(movieId1: number, movieId2: number): SimilarityComparison | null {
    const m1 = this.movieIndexById.get(movieId1);
    const m2 = this.movieIndexById.get(movieId2);
    if (m1 === undefined || m2 === undefined) return null;

    const result = this.computePairSimilarityByIdx(m1, m2);
    const mv1 = this.movies[m1];
    const mv2 = this.movies[m2];

    return {
      movie1: {
        movieId: mv1.movieId,
        title: mv1.title,
        genres: mv1.genres,
        avgRating: Number(this.movieMean[m1].toFixed(3)),
        ratingCount: this.movieCount[m1],
      },
      movie2: {
        movieId: mv2.movieId,
        title: mv2.title,
        genres: mv2.genres,
        avgRating: Number(this.movieMean[m2].toFixed(3)),
        ratingCount: this.movieCount[m2],
      },
      rawCosineSimilarity: Number(result.rawCosine.toFixed(4)),
      shrinkageSimilarity: Number(result.shrinkageSim.toFixed(4)),
      pearsonCorrelation:
        result.pearson !== null ? Number(result.pearson.toFixed(4)) : null,
      coRatedUserCount: result.coRatedCount,
      sharedPatterns: result.sharedPatterns,
    };
  }

  public getSimilarMovies(movieId: number, limit = 15): SimilarMovieItem[] {
    const mIdx = this.movieIndexById.get(movieId);
    if (mIdx === undefined) return [];

    const neighbors = this.topKNeighbors[mIdx].slice(0, limit);
    return neighbors.map((n) => {
      const mv = this.movies[n.movieIdx];
      return {
        movieId: mv.movieId,
        title: mv.title,
        cleanTitle: mv.cleanTitle,
        year: mv.year,
        genres: mv.genres,
        avgRating: Number(this.movieMean[n.movieIdx].toFixed(2)),
        ratingCount: this.movieCount[n.movieIdx],
        similarity: Number(n.sim.toFixed(4)),
        rawCosine: Number(n.rawCosine.toFixed(4)),
        coRatedCount: n.coRatedCount,
      };
    });
  }

  /**
   * Predict rating for an existing dataset user (used during train/test evaluation).
   */
  public predictForDatasetUserIdx(uIdx: number, targetMovieIdx: number): number {
    const userMean = this.userMean[uIdx];
    const uMovies = this.userMovieIdx[uIdx];
    const uRatings = this.userRatings[uIdx];
    const neighbors = this.topKNeighbors[targetMovieIdx];

    if (neighbors.length === 0 || uMovies.length === 0) {
      return this.clampRating(this.movieBayesianScore[targetMovieIdx]);
    }

    // Build quick lookup of neighbor similarities
    let weightedSum = 0;
    let absSimSum = 0;

    // Since uMovies is sorted, binary search or map; for fast eval we scan whichever is smaller
    if (neighbors.length <= uMovies.length) {
      for (let i = 0; i < neighbors.length; i++) {
        const n = neighbors[i];
        const pos = binarySearchInt32(uMovies, n.movieIdx);
        if (pos !== -1) {
          weightedSum += n.sim * (uRatings[pos] - userMean);
          absSimSum += Math.abs(n.sim);
        }
      }
    } else {
      for (let i = 0; i < uMovies.length; i++) {
        const m = uMovies[i];
        for (let j = 0; j < neighbors.length; j++) {
          if (neighbors[j].movieIdx === m) {
            weightedSum += neighbors[j].sim * (uRatings[i] - userMean);
            absSimSum += Math.abs(neighbors[j].sim);
            break;
          }
        }
      }
    }

    if (absSimSum <= 1e-9) {
      return this.clampRating(this.movieBayesianScore[targetMovieIdx]);
    }

    return this.clampRating(userMean + weightedSum / absSimSum);
  }

  /**
   * Predict rating for a guest profile given their rated movies, returning full explanation breakdown.
   */
  public predictForGuestProfile(
    userProfileRatings: UserRatingInput[],
    targetMovieId: number
  ): PredictionBreakdown | null {
    const targetIdx = this.movieIndexById.get(targetMovieId);
    if (targetIdx === undefined) return null;

    const targetMovie = this.movies[targetIdx];
    const validInputs = userProfileRatings.filter((r) => this.movieIndexById.has(r.movieId));
    const userMean =
      validInputs.length > 0
        ? validInputs.reduce((acc, r) => acc + r.rating, 0) / validInputs.length
        : this.globalMean;

    if (validInputs.length === 0) {
      const bayesian = this.clampRating(this.movieBayesianScore[targetIdx]);
      return {
        movieId: targetMovie.movieId,
        title: targetMovie.title,
        genres: targetMovie.genres,
        datasetAvgRating: Number(this.movieMean[targetIdx].toFixed(2)),
        datasetRatingCount: this.movieCount[targetIdx],
        userMeanRating: Number(this.globalMean.toFixed(2)),
        userRatingsCount: 0,
        estimatedRating: bayesian,
        rawPredictedBeforeClamp: Number(this.movieBayesianScore[targetIdx].toFixed(4)),
        isFallback: true,
        fallbackReason:
          'No rated movies in profile yet; using Bayesian popularity baseline.',
        formulaSummary: `Bayesian fallback: (sum_ratings + 25 * ${this.globalMean.toFixed(2)}) / (n + 25) = ${bayesian.toFixed(2)}`,
        neighborsUsed: [],
      };
    }

    // Map topK neighbors first, plus direct sparse pair similarity for all user-rated items
    const neighborMap = new Map<number, NeighborEntry>();
    for (const n of this.topKNeighbors[targetIdx]) {
      neighborMap.set(n.movieIdx, n);
    }

    const contributing: ContributingMovie[] = [];
    let weightedSum = 0;
    let absSimSum = 0;

    for (const input of validInputs) {
      const mIdx = this.movieIndexById.get(input.movieId)!;
      if (mIdx === targetIdx) continue;

      let simEntry = neighborMap.get(mIdx);
      if (!simEntry) {
        const direct = this.computePairSimilarityByIdx(targetIdx, mIdx);
        if (direct.shrinkageSim > 0.01) {
          simEntry = {
            movieIdx: mIdx,
            sim: direct.shrinkageSim,
            rawCosine: direct.rawCosine,
            coRatedCount: direct.coRatedCount,
          };
        }
      }

      if (simEntry && simEntry.sim > 0.01) {
        const deviation = input.rating - userMean;
        weightedSum += simEntry.sim * deviation;
        absSimSum += Math.abs(simEntry.sim);

        const ratedMv = this.movies[mIdx];
        contributing.push({
          movieId: ratedMv.movieId,
          title: ratedMv.title,
          genres: ratedMv.genres,
          userRating: input.rating,
          similarity: Number(simEntry.sim.toFixed(4)),
          rawCosine: Number(simEntry.rawCosine.toFixed(4)),
          coRatedCount: simEntry.coRatedCount,
          contributionWeight: Number((simEntry.sim * deviation).toFixed(4)),
        });
      }
    }

    contributing.sort((a, b) => b.similarity - a.similarity);

    if (absSimSum <= 1e-9 || contributing.length === 0) {
      const bayesian = this.clampRating(this.movieBayesianScore[targetIdx]);
      return {
        movieId: targetMovie.movieId,
        title: targetMovie.title,
        genres: targetMovie.genres,
        datasetAvgRating: Number(this.movieMean[targetIdx].toFixed(2)),
        datasetRatingCount: this.movieCount[targetIdx],
        userMeanRating: Number(userMean.toFixed(2)),
        userRatingsCount: validInputs.length,
        estimatedRating: bayesian,
        rawPredictedBeforeClamp: Number(this.movieBayesianScore[targetIdx].toFixed(4)),
        isFallback: true,
        fallbackReason:
          'No co-rated user overlap between this movie and your rated movies; using Bayesian popularity baseline.',
        formulaSummary: `Popularity baseline fallback = ${bayesian.toFixed(2)}`,
        neighborsUsed: [],
      };
    }

    // Blend slightly with item's Bayesian mean when very few neighbors overlap (1 neighbor) for stability,
    // while keeping pure mean-deviation prediction when >= 2 neighbors match
    const rawPred = userMean + weightedSum / absSimSum;
    const clamped = this.clampRating(rawPred);

    return {
      movieId: targetMovie.movieId,
      title: targetMovie.title,
      genres: targetMovie.genres,
      datasetAvgRating: Number(this.movieMean[targetIdx].toFixed(2)),
      datasetRatingCount: this.movieCount[targetIdx],
      userMeanRating: Number(userMean.toFixed(2)),
      userRatingsCount: validInputs.length,
      estimatedRating: clamped,
      rawPredictedBeforeClamp: Number(rawPred.toFixed(4)),
      isFallback: false,
      formulaSummary: `r_hat = ${userMean.toFixed(2)} + (${weightedSum.toFixed(3)}) / (${absSimSum.toFixed(3)}) = ${rawPred.toFixed(2)}`,
      neighborsUsed: contributing.slice(0, 10),
    };
  }

  /**
   * Generates personalized recommendations for a guest user profile.
   * Excludes already-rated movies, uses popularity fallback if < 5 ratings.
   */
  public recommendForProfile(
    userProfileRatings: UserRatingInput[],
    options?: {
      limit?: number;
      genre?: string;
      minRating?: number;
      sortBy?: 'predicted' | 'similarity';
    }
  ): RecommendationItem[] {
    const limit = options?.limit ?? 10;
    const genreFilter = options?.genre && options.genre !== 'All' ? options.genre : null;
    const minRating = options?.minRating ?? 0;
    const sortBy = options?.sortBy ?? 'predicted';

    const ratedMovieIds = new Set<number>(userProfileRatings.map((r) => r.movieId));
    const validRatings = userProfileRatings.filter((r) => this.movieIndexById.has(r.movieId));

    // Popularity-based fallback when user has fewer than 5 ratings
    if (validRatings.length < 5) {
      const results: RecommendationItem[] = [];
      for (const mIdx of this.popularOrder) {
        const mv = this.movies[mIdx];
        if (ratedMovieIds.has(mv.movieId)) continue;
        if (genreFilter && !mv.genres.includes(genreFilter)) continue;

        const est = this.clampRating(this.movieBayesianScore[mIdx]);
        if (est < minRating) continue;

        results.push({
          movieId: mv.movieId,
          title: mv.title,
          cleanTitle: mv.cleanTitle,
          year: mv.year,
          genres: mv.genres,
          avgRating: Number(this.movieMean[mIdx].toFixed(2)),
          ratingCount: this.movieCount[mIdx],
          estimatedRating: est,
          similarityScore: 0,
          isFallback: true,
          explanation: `Popularity baseline recommendation (${this.movieCount[mIdx]} dataset ratings, ${this.movieMean[mIdx].toFixed(2)} avg). Rate at least 5 movies to unlock personalized Item-Based Collaborative Filtering.`,
          contributingMovies: [],
          tags: this.tagsByMovie.get(mv.movieId) ?? [],
        });

        if (results.length >= limit) break;
      }
      return results;
    }

    const userMean =
      validRatings.reduce((acc, r) => acc + r.rating, 0) / validRatings.length;

    // Candidate accumulation across top-K neighbors of each user-rated movie
    const candidateContrib = new Map<
      number,
      {
        weightedSum: number;
        absSimSum: number;
        maxSim: number;
        contributors: ContributingMovie[];
      }
    >();

    for (const input of validRatings) {
      const ratedIdx = this.movieIndexById.get(input.movieId)!;
      const ratedMv = this.movies[ratedIdx];
      const neighbors = this.topKNeighbors[ratedIdx];
      const deviation = input.rating - userMean;

      for (const n of neighbors) {
        const candMv = this.movies[n.movieIdx];
        if (ratedMovieIds.has(candMv.movieId)) continue;
        if (this.movieCount[n.movieIdx] < 5) continue; // avoid ultra-noisy single-rater items

        let entry = candidateContrib.get(n.movieIdx);
        if (!entry) {
          entry = {
            weightedSum: 0,
            absSimSum: 0,
            maxSim: 0,
            contributors: [],
          };
          candidateContrib.set(n.movieIdx, entry);
        }

        entry.weightedSum += n.sim * deviation;
        entry.absSimSum += Math.abs(n.sim);
        if (n.sim > entry.maxSim) entry.maxSim = n.sim;
        entry.contributors.push({
          movieId: ratedMv.movieId,
          title: ratedMv.title,
          genres: ratedMv.genres,
          userRating: input.rating,
          similarity: Number(n.sim.toFixed(4)),
          rawCosine: Number(n.rawCosine.toFixed(4)),
          coRatedCount: n.coRatedCount,
          contributionWeight: Number((n.sim * deviation).toFixed(4)),
        });
      }
    }

    const recommendations: RecommendationItem[] = [];

    for (const [candIdx, entry] of candidateContrib.entries()) {
      if (entry.absSimSum <= 1e-9) continue;
      const mv = this.movies[candIdx];
      if (genreFilter && !mv.genres.includes(genreFilter)) continue;

      // Compute weighted mean-deviation prediction
      const cfPred = userMean + entry.weightedSum / entry.absSimSum;

      // Confidence-weighted calibration with item Bayesian quality when only 1 neighbor matched
      // so an item rated by 5 people with 1 weak neighbor doesn't artificially outrank strong multi-neighbor matches
      const neighborSupport = entry.contributors.length;
      const itemQuality = this.movieBayesianScore[candIdx];
      const supportWeight = Math.min(1, neighborSupport / 2.5);
      const blended =
        supportWeight * cfPred + (1 - supportWeight) * (0.65 * cfPred + 0.35 * itemQuality);

      const estimatedRating = this.clampRating(blended);
      if (estimatedRating < minRating) continue;

      // Similarity strength normalized across contributing neighbors
      const avgSim =
        entry.contributors.reduce((s, c) => s + c.similarity, 0) /
        entry.contributors.length;
      const similarityScore = Number(
        Math.min(0.99, 0.65 * entry.maxSim + 0.35 * avgSim).toFixed(4)
      );

      entry.contributors.sort((a, b) => b.similarity - a.similarity);
      const topDrivers = entry.contributors.slice(0, 4);

      const positiveDrivers = topDrivers.filter((d) => d.userRating >= 3.5);
      const explanation = this.buildExplanation(
        mv,
        positiveDrivers.length > 0 ? positiveDrivers : topDrivers,
        estimatedRating,
        similarityScore
      );

      recommendations.push({
        movieId: mv.movieId,
        title: mv.title,
        cleanTitle: mv.cleanTitle,
        year: mv.year,
        genres: mv.genres,
        avgRating: Number(this.movieMean[candIdx].toFixed(2)),
        ratingCount: this.movieCount[candIdx],
        estimatedRating,
        similarityScore,
        isFallback: false,
        explanation,
        contributingMovies: topDrivers,
        tags: this.tagsByMovie.get(mv.movieId) ?? [],
      });
    }

    // Sort by chosen criterion
    recommendations.sort((a, b) => {
      if (sortBy === 'similarity') {
        if (Math.abs(b.similarityScore - a.similarityScore) > 1e-4) {
          return b.similarityScore - a.similarityScore;
        }
        return b.estimatedRating - a.estimatedRating;
      }
      // Default: sort by predicted rating, breaking close ties with similarity strength and rating count
      if (Math.abs(b.estimatedRating - a.estimatedRating) > 0.02) {
        return b.estimatedRating - a.estimatedRating;
      }
      if (Math.abs(b.similarityScore - a.similarityScore) > 1e-4) {
        return b.similarityScore - a.similarityScore;
      }
      return b.ratingCount - a.ratingCount;
    });

    // If genre filter left fewer than `limit`, top up with popularity fallback in that genre
    if (recommendations.length < limit) {
      const seen = new Set<number>([
        ...ratedMovieIds,
        ...recommendations.map((r) => r.movieId),
      ]);
      for (const mIdx of this.popularOrder) {
        if (recommendations.length >= limit) break;
        const mv = this.movies[mIdx];
        if (seen.has(mv.movieId)) continue;
        if (genreFilter && !mv.genres.includes(genreFilter)) continue;

        const est = this.clampRating(this.movieBayesianScore[mIdx]);
        if (est < minRating) continue;

        recommendations.push({
          movieId: mv.movieId,
          title: mv.title,
          cleanTitle: mv.cleanTitle,
          year: mv.year,
          genres: mv.genres,
          avgRating: Number(this.movieMean[mIdx].toFixed(2)),
          ratingCount: this.movieCount[mIdx],
          estimatedRating: est,
          similarityScore: 0,
          isFallback: true,
          explanation: `Popularity fallback within ${genreFilter ?? 'catalog'} (${this.movieCount[mIdx]} dataset ratings). No direct neighbor overlap met the threshold.`,
          contributingMovies: [],
          tags: this.tagsByMovie.get(mv.movieId) ?? [],
        });
      }
    }

    return recommendations.slice(0, limit);
  }

  private buildExplanation(
    target: RawMovie,
    drivers: ContributingMovie[],
    estimatedRating: number,
    similarityScore: number
  ): string {
    if (drivers.length === 0) {
      return `Estimated ${estimatedRating.toFixed(2)}/5 based on overall collaborative rating patterns.`;
    }
    if (drivers.length === 1) {
      const d = drivers[0];
      return `Shares strong co-rating patterns (${(d.rawCosine * 100).toFixed(0)}% cosine similarity across ${d.coRatedCount} shared viewers) with "${d.title}", which you rated ${d.userRating.toFixed(1)}★.`;
    }
    const primary = drivers[0];
    const secondary = drivers[1];
    return `Aligned with your ratings for "${primary.title}" (${primary.userRating.toFixed(1)}★, cos=${primary.rawCosine.toFixed(2)}) and "${secondary.title}" (${secondary.userRating.toFixed(1)}★, cos=${secondary.rawCosine.toFixed(2)}), yielding a ${(similarityScore * 100).toFixed(0)}% collaborative match in ${target.genres.slice(0, 2).join(' / ')}.`;
  }

  private clampRating(val: number): number {
    const clamped = Math.max(0.5, Math.min(5.0, val));
    return Number(clamped.toFixed(2));
  }
}

function binarySearchInt32(arr: Int32Array, target: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const val = arr[mid];
    if (val === target) return mid;
    if (val < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
