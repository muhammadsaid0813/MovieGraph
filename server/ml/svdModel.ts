import type { RawMovie, RawRating } from './types.ts';

/**
 * Regularized Biased Matrix Factorization (Truncated SVD approximation via SGD)
 * Models r_hat(u, i) = mu + b_u + b_i + p_u · q_i over sparse training ratings.
 */
export class TruncatedSVDModel {
  private readonly k: number;
  private readonly globalMean: number;
  private readonly userIndexById: Map<number, number>;
  private readonly movieIndexById: Map<number, number>;
  private readonly userBias: Float64Array;
  private readonly itemBias: Float64Array;
  private readonly userFactors: Float64Array; // numUsers * k
  private readonly itemFactors: Float64Array; // numMovies * k

  constructor(
    movies: RawMovie[],
    trainRatings: RawRating[],
    options?: { factors?: number; epochs?: number; lr?: number; reg?: number }
  ) {
    const k = options?.factors ?? 20;
    const epochs = options?.epochs ?? 22;
    const lr = options?.lr ?? 0.008;
    const reg = options?.reg ?? 0.045;
    this.k = k;

    this.movieIndexById = new Map();
    movies.forEach((m, idx) => this.movieIndexById.set(m.movieId, idx));

    const userSet = new Set<number>();
    let sum = 0;
    for (const r of trainRatings) {
      userSet.add(r.userId);
      sum += r.rating;
    }
    const userIds = Array.from(userSet).sort((a, b) => a - b);
    this.userIndexById = new Map();
    userIds.forEach((id, idx) => this.userIndexById.set(id, idx));

    const numUsers = userIds.length;
    const numMovies = movies.length;
    this.globalMean = trainRatings.length > 0 ? sum / trainRatings.length : 3.5;

    this.userBias = new Float64Array(numUsers);
    this.itemBias = new Float64Array(numMovies);
    this.userFactors = new Float64Array(numUsers * k);
    this.itemFactors = new Float64Array(numMovies * k);

    // Deterministic seeded initialization
    let seed = 42197;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const scale = 0.08 / Math.sqrt(k);
    for (let i = 0; i < this.userFactors.length; i++) {
      this.userFactors[i] = (rand() - 0.5) * 2 * scale;
    }
    for (let i = 0; i < this.itemFactors.length; i++) {
      this.itemFactors[i] = (rand() - 0.5) * 2 * scale;
    }

    // Flatten training triples for tight SGD loop
    const n = trainRatings.length;
    const uIdxArr = new Int32Array(n);
    const mIdxArr = new Int32Array(n);
    const rArr = new Float64Array(n);
    let validN = 0;

    for (let i = 0; i < n; i++) {
      const r = trainRatings[i];
      const u = this.userIndexById.get(r.userId);
      const m = this.movieIndexById.get(r.movieId);
      if (u !== undefined && m !== undefined) {
        uIdxArr[validN] = u;
        mIdxArr[validN] = m;
        rArr[validN] = r.rating;
        validN++;
      }
    }

    for (let epoch = 0; epoch < epochs; epoch++) {
      const currentLr = lr * Math.pow(0.95, epoch);
      for (let idx = 0; idx < validN; idx++) {
        const u = uIdxArr[idx];
        const m = mIdxArr[idx];
        const r = rArr[idx];

        const uOff = u * k;
        const mOff = m * k;

        let dot = 0;
        for (let f = 0; f < k; f++) {
          dot += this.userFactors[uOff + f] * this.itemFactors[mOff + f];
        }

        const pred = this.globalMean + this.userBias[u] + this.itemBias[m] + dot;
        const err = r - pred;

        this.userBias[u] += currentLr * (err - reg * this.userBias[u]);
        this.itemBias[m] += currentLr * (err - reg * this.itemBias[m]);

        for (let f = 0; f < k; f++) {
          const uf = this.userFactors[uOff + f];
          const mf = this.itemFactors[mOff + f];
          this.userFactors[uOff + f] = uf + currentLr * (err * mf - reg * uf);
          this.itemFactors[mOff + f] = mf + currentLr * (err * uf - reg * mf);
        }
      }
    }
  }

  public predictById(userId: number, movieId: number): number {
    const u = this.userIndexById.get(userId);
    const m = this.movieIndexById.get(movieId);
    if (m === undefined) return this.globalMean;
    if (u === undefined) {
      return clampRating(this.globalMean + this.itemBias[m]);
    }
    return this.predictByIdx(u, m);
  }

  public predictByIdx(u: number, m: number): number {
    const k = this.k;
    const uOff = u * k;
    const mOff = m * k;
    let dot = 0;
    for (let f = 0; f < k; f++) {
      dot += this.userFactors[uOff + f] * this.itemFactors[mOff + f];
    }
    return clampRating(this.globalMean + this.userBias[u] + this.itemBias[m] + dot);
  }

  public getUserIdx(userId: number): number | undefined {
    return this.userIndexById.get(userId);
  }

  public getMovieIdx(movieId: number): number | undefined {
    return this.movieIndexById.get(movieId);
  }
}

function clampRating(v: number): number {
  return Math.max(0.5, Math.min(5.0, v));
}
