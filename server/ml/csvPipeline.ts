import fs from 'node:fs';
import path from 'node:path';
import type {
  DatasetStats,
  GenreCount,
  ParsedDataset,
  RatingDistributionBin,
  RawMovie,
  RawRating,
} from './types.ts';

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        fields.push(current);
        current = '';
      } else if (ch !== '\r') {
        current += ch;
      }
    }
  }
  fields.push(current);
  return fields;
}

function splitTitleAndYear(rawTitle: string): { cleanTitle: string; year: number | null } {
  const trimmed = rawTitle.trim();
  const match = trimmed.match(/^(.*)\((\d{4})\)\s*$/);
  if (match) {
    const year = Number(match[2]);
    if (year >= 1880 && year <= 2035) {
      return { cleanTitle: match[1].trim(), year };
    }
  }
  return { cleanTitle: trimmed, year: null };
}

function normalizeHeader(header: string[]): Map<string, number> {
  const map = new Map<string, number>();
  header.forEach((col, idx) => {
    map.set(col.trim().replace(/^\uFEFF/, ''), idx);
  });
  return map;
}

export function parseCsvDatasetFromStrings(params: {
  moviesCsv: string;
  ratingsCsv: string;
  tagsCsv?: string;
  datasetName: string;
  isDemo?: boolean;
}): ParsedDataset {
  const { moviesCsv, ratingsCsv, tagsCsv, datasetName, isDemo = false } = params;

  const movieLines = moviesCsv.split(/\n/).filter((l) => l.trim().length > 0);
  if (movieLines.length < 2) {
    throw new Error('movies.csv must contain a header row and at least one movie record.');
  }

  const movieHeader = normalizeHeader(parseCsvLine(movieLines[0]));
  for (const required of ['movieId', 'title', 'genres']) {
    if (!movieHeader.has(required)) {
      throw new Error(`movies.csv is missing required column "${required}".`);
    }
  }

  const mIdIdx = movieHeader.get('movieId')!;
  const mTitleIdx = movieHeader.get('title')!;
  const mGenresIdx = movieHeader.get('genres')!;

  const movieMap = new Map<number, RawMovie>();
  let skippedInvalidRows = 0;

  for (let i = 1; i < movieLines.length; i++) {
    const cols = parseCsvLine(movieLines[i]);
    if (cols.length <= Math.max(mIdIdx, mTitleIdx, mGenresIdx)) {
      skippedInvalidRows++;
      continue;
    }
    const movieId = Number.parseInt(cols[mIdIdx].trim(), 10);
    const title = cols[mTitleIdx].trim();
    const rawGenres = cols[mGenresIdx].trim();

    if (!Number.isFinite(movieId) || movieId <= 0 || !title) {
      skippedInvalidRows++;
      continue;
    }

    if (movieMap.has(movieId)) {
      continue;
    }

    const genres =
      !rawGenres || rawGenres === '(no genres listed)'
        ? ['Unclassified']
        : rawGenres
            .split('|')
            .map((g) => g.trim())
            .filter(Boolean);

    const { cleanTitle, year } = splitTitleAndYear(title);
    movieMap.set(movieId, {
      movieId,
      title,
      cleanTitle,
      year,
      genres: genres.length > 0 ? genres : ['Unclassified'],
    });
  }

  if (movieMap.size === 0) {
    throw new Error('No valid movie records found in movies.csv.');
  }

  const ratingLines = ratingsCsv.split(/\n/).filter((l) => l.trim().length > 0);
  if (ratingLines.length < 2) {
    throw new Error('ratings.csv must contain a header row and at least one rating record.');
  }

  const ratingHeader = normalizeHeader(parseCsvLine(ratingLines[0]));
  for (const required of ['userId', 'movieId', 'rating']) {
    if (!ratingHeader.has(required)) {
      throw new Error(`ratings.csv is missing required column "${required}".`);
    }
  }

  const rUserIdx = ratingHeader.get('userId')!;
  const rMovieIdx = ratingHeader.get('movieId')!;
  const rRatingIdx = ratingHeader.get('rating')!;
  const rTsIdx = ratingHeader.get('timestamp');

  // Deduplicate by (userId, movieId), keeping the latest timestamp
  const dedupMap = new Map<string, RawRating>();
  let deduplicatedRatings = 0;

  for (let i = 1; i < ratingLines.length; i++) {
    const cols = parseCsvLine(ratingLines[i]);
    if (cols.length <= Math.max(rUserIdx, rMovieIdx, rRatingIdx)) {
      skippedInvalidRows++;
      continue;
    }

    const userId = Number.parseInt(cols[rUserIdx].trim(), 10);
    const movieId = Number.parseInt(cols[rMovieIdx].trim(), 10);
    const rating = Number.parseFloat(cols[rRatingIdx].trim());
    const timestamp =
      rTsIdx !== undefined && cols[rTsIdx] !== undefined
        ? Number.parseInt(cols[rTsIdx].trim(), 10) || 0
        : i;

    if (
      !Number.isFinite(userId) ||
      userId <= 0 ||
      !Number.isFinite(movieId) ||
      !movieMap.has(movieId) ||
      !Number.isFinite(rating) ||
      rating < 0.5 ||
      rating > 5.0
    ) {
      skippedInvalidRows++;
      continue;
    }

    // Normalize rating to 0.5 increments if needed, preserving exact valid decimals
    const key = `${userId}:${movieId}`;
    const existing = dedupMap.get(key);
    if (existing) {
      deduplicatedRatings++;
      if (timestamp >= existing.timestamp) {
        dedupMap.set(key, { userId, movieId, rating, timestamp });
      }
    } else {
      dedupMap.set(key, { userId, movieId, rating, timestamp });
    }
  }

  const ratings = Array.from(dedupMap.values());
  if (ratings.length === 0) {
    throw new Error('No valid ratings matched movies in ratings.csv.');
  }

  // Optional tags.csv
  const tagsByMovie = new Map<number, string[]>();
  let totalTags = 0;
  if (tagsCsv && tagsCsv.trim().length > 0) {
    const tagLines = tagsCsv.split(/\n/).filter((l) => l.trim().length > 0);
    if (tagLines.length >= 2) {
      const tagHeader = normalizeHeader(parseCsvLine(tagLines[0]));
      if (tagHeader.has('movieId') && tagHeader.has('tag')) {
        const tMovieIdx = tagHeader.get('movieId')!;
        const tTagIdx = tagHeader.get('tag')!;
        const tagCounts = new Map<number, Map<string, number>>();

        for (let i = 1; i < tagLines.length; i++) {
          const cols = parseCsvLine(tagLines[i]);
          if (cols.length <= Math.max(tMovieIdx, tTagIdx)) continue;
          const movieId = Number.parseInt(cols[tMovieIdx].trim(), 10);
          const tag = cols[tTagIdx].trim();
          if (!movieMap.has(movieId) || !tag) continue;
          totalTags++;
          let counts = tagCounts.get(movieId);
          if (!counts) {
            counts = new Map<string, number>();
            tagCounts.set(movieId, counts);
          }
          const lower = tag.toLowerCase();
          counts.set(lower, (counts.get(lower) || 0) + 1);
        }

        for (const [movieId, counts] of tagCounts.entries()) {
          const sorted = Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([t]) => t);
          tagsByMovie.set(movieId, sorted);
        }
      }
    }
  }

  const movies = Array.from(movieMap.values()).sort((a, b) => a.movieId - b.movieId);

  // Compute authentic dataset statistics
  const userCounts = new Map<number, number>();
  const movieCounts = new Map<number, number>();
  const distBins = new Map<number, number>();
  for (let b = 0.5; b <= 5.0; b += 0.5) {
    distBins.set(b, 0);
  }

  let sumRatings = 0;
  for (const r of ratings) {
    sumRatings += r.rating;
    userCounts.set(r.userId, (userCounts.get(r.userId) || 0) + 1);
    movieCounts.set(r.movieId, (movieCounts.get(r.movieId) || 0) + 1);
    const snapped = Math.round(r.rating * 2) / 2;
    distBins.set(snapped, (distBins.get(snapped) || 0) + 1);
  }

  const genreCountsMap = new Map<string, number>();
  for (const m of movies) {
    for (const g of m.genres) {
      if (g !== 'Unclassified') {
        genreCountsMap.set(g, (genreCountsMap.get(g) || 0) + 1);
      }
    }
  }

  const genres: GenreCount[] = Array.from(genreCountsMap.entries())
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count);

  const ratingDistribution: RatingDistributionBin[] = Array.from(distBins.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([rating, count]) => ({
      rating,
      label: rating.toFixed(1),
      count,
    }));

  const sortedUserCounts = Array.from(userCounts.values()).sort((a, b) => a - b);
  const sortedMovieCounts = Array.from(movieCounts.values()).sort((a, b) => a - b);
  const median = (arr: number[]) =>
    arr.length === 0 ? 0 : arr[Math.floor(arr.length / 2)];

  const totalUsers = userCounts.size;
  const totalMovies = movies.length;
  const totalRatings = ratings.length;
  const matrixCells = totalUsers * totalMovies;
  const sparsity = matrixCells > 0 ? 1 - totalRatings / matrixCells : 0;

  const stats: DatasetStats = {
    datasetName,
    isDemo,
    totalMovies,
    totalRatings,
    totalUsers,
    totalGenres: genres.length,
    totalTags,
    sparsity,
    avgRating: sumRatings / totalRatings,
    medianRatingsPerUser: median(sortedUserCounts),
    medianRatingsPerMovie: median(sortedMovieCounts),
    skippedInvalidRows,
    deduplicatedRatings,
    genres,
    ratingDistribution,
    loadedAt: new Date().toISOString(),
  };

  return {
    datasetName,
    isDemo,
    movies,
    ratings,
    tagsByMovie,
    stats,
  };
}

export function loadDefaultMovieLensDataset(rootDir: string): ParsedDataset {
  const candidates = [
    path.join(rootDir, 'data', 'raw', 'ml-latest-small'),
    path.join(rootDir, 'data', 'raw'),
  ];

  for (const dir of candidates) {
    const moviesPath = path.join(dir, 'movies.csv');
    const ratingsPath = path.join(dir, 'ratings.csv');
    const tagsPath = path.join(dir, 'tags.csv');

    if (fs.existsSync(moviesPath) && fs.existsSync(ratingsPath)) {
      const moviesCsv = fs.readFileSync(moviesPath, 'utf-8');
      const ratingsCsv = fs.readFileSync(ratingsPath, 'utf-8');
      const tagsCsv = fs.existsSync(tagsPath) ? fs.readFileSync(tagsPath, 'utf-8') : undefined;

      return parseCsvDatasetFromStrings({
        moviesCsv,
        ratingsCsv,
        tagsCsv,
        datasetName: 'MovieLens ml-latest-small',
        isDemo: false,
      });
    }
  }

  // Clearly labeled DEMO fallback if CSV files are absent
  return parseCsvDatasetFromStrings({
    moviesCsv: DEMO_MOVIES_CSV,
    ratingsCsv: DEMO_RATINGS_CSV,
    datasetName: 'DEMO Fallback Dataset (MovieLens CSVs not found)',
    isDemo: true,
  });
}

const DEMO_MOVIES_CSV = `movieId,title,genres
1,Toy Story (1995),Adventure|Animation|Children|Comedy|Fantasy
2,Jumanji (1995),Adventure|Children|Fantasy
6,Heat (1995),Action|Crime|Thriller
47,Seven (a.k.a. Se7en) (1995),Mystery|Thriller
50,Usual Suspects, The (1995),Crime|Mystery|Thriller
260,Star Wars: Episode IV - A New Hope (1977),Action|Adventure|Sci-Fi
296,Pulp Fiction (1994),Comedy|Crime|Drama|Thriller
318,Shawshank Redemption, The (1994),Crime|Drama
356,Forrest Gump (1994),Comedy|Drama|Romance|War
480,Jurassic Park (1993),Action|Adventure|Sci-Fi|Thriller
527,Schindler's List (1993),Drama|War
589,Terminator 2: Judgment Day (1991),Action|Sci-Fi
593,Silence of the Lambs, The (1991),Crime|Horror|Thriller
858,Godfather, The (1972),Crime|Drama
1196,Star Wars: Episode V - The Empire Strikes Back (1980),Action|Adventure|Sci-Fi
1210,Star Wars: Episode VI - Return of the Jedi (1983),Action|Adventure|Sci-Fi
2571,Matrix, The (1999),Action|Sci-Fi|Thriller
2959,Fight Club (1999),Action|Crime|Drama|Thriller
4993,Lord of the Rings: The Fellowship of the Ring, The (2001),Adventure|Fantasy
79132,Inception (2010),Action|Crime|Drama|Mystery|Sci-Fi|Thriller|IMAX
`;

const DEMO_RATINGS_CSV = `userId,movieId,rating,timestamp
1,1,4.0,964982703
1,47,5.0,964983815
1,50,5.0,964982931
1,260,5.0,964980868
1,296,4.5,964982224
1,2571,5.0,964982224
2,318,5.0,1445714835
2,356,4.5,1445714885
2,858,5.0,1445715000
2,79132,4.5,1445715220
3,260,5.0,1306463500
3,480,4.0,1306463600
3,589,4.5,1306463700
3,1196,5.0,1306463800
3,1210,4.5,1306463900
3,2571,5.0,1306464000
4,47,4.5,1007569000
4,50,5.0,1007569100
4,296,5.0,1007569200
4,318,4.5,1007569300
4,593,5.0,1007569400
4,2959,5.0,1007569500
5,1,4.5,1100000100
5,2,3.5,1100000200
5,356,4.0,1100000300
5,4993,4.5,1100000400
6,6,4.5,1200000100
6,47,4.0,1200000200
6,593,4.5,1200000300
6,858,5.0,1200000400
6,2959,4.5,1200000500
6,79132,5.0,1200000600
`;
