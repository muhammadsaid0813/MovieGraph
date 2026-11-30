import type { ItemBasedCFEngine, UserRatingInput } from './collaborativeFiltering.ts';
import type { GraphEdge, GraphNode, MovieGraphPayload } from './types.ts';

export const GENRE_COLOR_MAP: Record<string, string> = {
  Action: '#F97316',
  Adventure: '#F59E0B',
  Animation: '#EC4899',
  Children: '#F472B6',
  Comedy: '#EAB308',
  Crime: '#EF4444',
  Documentary: '#10B981',
  Drama: '#8B5CF6',
  Fantasy: '#A855F7',
  'Film-Noir': '#64748B',
  Horror: '#DC2626',
  IMAX: '#38BDF8',
  Musical: '#D946EF',
  Mystery: '#6366F1',
  Romance: '#FB7185',
  'Sci-Fi': '#06B6D4',
  Thriller: '#14B8A6',
  War: '#84CC16',
  Western: '#D97706',
  Unclassified: '#94A3B8',
};

export function getGenreColor(genre: string): string {
  return GENRE_COLOR_MAP[genre] ?? '#94A3B8';
}

/**
 * Builds a focused 3D Movie Universe subgraph around either a selected movie or
 * the user's personalized taste profile, computing deterministic 3D coordinates
 * via similarity-weighted spring-repulsion relaxation.
 */
export function buildMovieUniverseGraph(params: {
  engine: ItemBasedCFEngine;
  movieId?: number;
  userRatings: UserRatingInput[];
  mode?: 'movie' | 'profile';
}): MovieGraphPayload {
  const { engine, userRatings } = params;
  const userRatingMap = new Map<number, number>();
  for (const r of userRatings) {
    userRatingMap.set(r.movieId, r.rating);
  }

  // Pick center movie
  let centerMovieId = params.movieId;
  let mode: 'movie' | 'profile' = params.mode ?? (centerMovieId ? 'movie' : 'profile');

  if (!centerMovieId || !engine.movieIndexById.has(centerMovieId)) {
    if (userRatings.length > 0) {
      // Highest-rated movie in user's profile with most neighbors
      const sortedUser = userRatings
        .filter((r) => engine.movieIndexById.has(r.movieId))
        .sort((a, b) => b.rating - a.rating);
      centerMovieId = sortedUser[0]?.movieId ?? engine.movies[engine.popularOrder[0]].movieId;
      mode = 'profile';
    } else {
      centerMovieId = engine.movies[engine.popularOrder[0]].movieId;
      mode = 'movie';
    }
  }

  const centerIdx = engine.movieIndexById.get(centerMovieId)!;

  // Generate recommendations if user has ratings
  const recs =
    userRatings.length >= 5
      ? engine.recommendForProfile(userRatings, { limit: 18 })
      : [];
  const recMap = new Map<number, number>();
  for (const r of recs) {
    recMap.set(r.movieId, r.estimatedRating);
  }

  // Collect node indices (max ~95 nodes for crystal-clear 3D legibility & performance)
  const nodeMeta = new Map<
    number,
    {
      role: GraphNode['role'];
      simToCenter: number;
    }
  >();

  nodeMeta.set(centerIdx, { role: 'center', simToCenter: 1.0 });

  // 1st-hop similar movies to center (top 28)
  const firstHop = engine.topKNeighbors[centerIdx].slice(0, 28);
  for (const n of firstHop) {
    const mid = engine.movies[n.movieIdx].movieId;
    let role: GraphNode['role'] = 'similar';
    if (userRatingMap.has(mid)) role = 'rated';
    else if (recMap.has(mid)) role = 'recommended';
    nodeMeta.set(n.movieIdx, { role, simToCenter: n.rawCosine });
  }

  // Include user-rated movies & top recommendations so the personalized galaxy always connects them
  for (const r of userRatings.slice(0, 16)) {
    const idx = engine.movieIndexById.get(r.movieId);
    if (idx !== undefined && !nodeMeta.has(idx)) {
      const pair = engine.computePairSimilarityByIdx(centerIdx, idx);
      nodeMeta.set(idx, { role: 'rated', simToCenter: pair.rawCosine });
    }
  }

  for (const rec of recs.slice(0, 14)) {
    const idx = engine.movieIndexById.get(rec.movieId);
    if (idx !== undefined && !nodeMeta.has(idx)) {
      const pair = engine.computePairSimilarityByIdx(centerIdx, idx);
      nodeMeta.set(idx, { role: 'recommended', simToCenter: pair.rawCosine });
    }
  }

  // 2nd-hop bridge movies from the top 10 1st-hop neighbors (up to 92 total nodes)
  for (const h1 of firstHop.slice(0, 10)) {
    if (nodeMeta.size >= 92) break;
    const secondHop = engine.topKNeighbors[h1.movieIdx].slice(0, 5);
    for (const h2 of secondHop) {
      if (nodeMeta.size >= 92) break;
      if (!nodeMeta.has(h2.movieIdx)) {
        const mid = engine.movies[h2.movieIdx].movieId;
        const pair = engine.computePairSimilarityByIdx(centerIdx, h2.movieIdx);
        let role: GraphNode['role'] = 'bridge';
        if (userRatingMap.has(mid)) role = 'rated';
        else if (recMap.has(mid)) role = 'recommended';
        nodeMeta.set(h2.movieIdx, { role, simToCenter: pair.rawCosine });
      }
    }
  }

  const nodeIndices = Array.from(nodeMeta.keys());
  const posIdxMap = new Map<number, number>();
  nodeIndices.forEach((mIdx, i) => posIdxMap.set(mIdx, i));

  // Build real similarity edges among selected nodes
  const edges: GraphEdge[] = [];
  const edgeSet = new Set<string>();

  for (let i = 0; i < nodeIndices.length; i++) {
    const m1 = nodeIndices[i];
    const neighbors = engine.topKNeighbors[m1];
    let addedForNode = 0;
    for (const n of neighbors) {
      if (!posIdxMap.has(n.movieIdx)) continue;
      const a = Math.min(m1, n.movieIdx);
      const b = Math.max(m1, n.movieIdx);
      const key = `${a}:${b}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);

      const idA = engine.movies[a].movieId;
      const idB = engine.movies[b].movieId;
      const isRecEdge =
        (userRatingMap.has(idA) && recMap.has(idB)) ||
        (userRatingMap.has(idB) && recMap.has(idA));

      edges.push({
        source: idA,
        target: idB,
        similarity: Number(n.rawCosine.toFixed(4)),
        coRatedCount: n.coRatedCount,
        isRecommendationEdge: isRecEdge,
      });
      addedForNode++;
      if (m1 !== centerIdx && addedForNode >= 5) break;
    }
  }

  // Ensure every non-center node without an edge connects to its best match in the subgraph if co-rated > 0
  const connectedIds = new Set<number>();
  for (const e of edges) {
    connectedIds.add(e.source);
    connectedIds.add(e.target);
  }
  for (const mIdx of nodeIndices) {
    if (mIdx === centerIdx) continue;
    const mid = engine.movies[mIdx].movieId;
    if (!connectedIds.has(mid)) {
      const pair = engine.computePairSimilarityByIdx(centerIdx, mIdx);
      if (pair.rawCosine > 0.02) {
        edges.push({
          source: centerMovieId,
          target: mid,
          similarity: Number(pair.rawCosine.toFixed(4)),
          coRatedCount: pair.coRatedCount,
          isRecommendationEdge: recMap.has(mid),
        });
      }
    }
  }

  // Deterministic 3D Similarity-Based Force Layout
  const count = nodeIndices.length;
  const px = new Float64Array(count);
  const py = new Float64Array(count);
  const pz = new Float64Array(count);

  // Initial spherical placement keyed by movieId hash and similarity radius
  for (let i = 0; i < count; i++) {
    const mIdx = nodeIndices[i];
    if (mIdx === centerIdx) {
      px[i] = 0;
      py[i] = 0;
      pz[i] = 0;
      continue;
    }
    const meta = nodeMeta.get(mIdx)!;
    const mv = engine.movies[mIdx];
    const radius = 6 + (1 - Math.min(0.95, meta.simToCenter)) * 22;
    // Golden-angle / deterministic hash distribution on sphere
    const phi = Math.acos(1 - (2 * ((i * 7 + mv.movieId) % count + 0.5)) / count);
    const theta = ((mv.movieId * 2.3999632) % (Math.PI * 2));
    px[i] = radius * Math.sin(phi) * Math.cos(theta);
    py[i] = radius * Math.cos(phi) * 0.72;
    pz[i] = radius * Math.sin(phi) * Math.sin(theta);
  }

  // Convert edges to index pairs for fast relaxation
  const edgeIdxPairs: Array<{ i: number; j: number; sim: number }> = [];
  for (const e of edges) {
    const mA = engine.movieIndexById.get(e.source);
    const mB = engine.movieIndexById.get(e.target);
    if (mA === undefined || mB === undefined) continue;
    const i = posIdxMap.get(mA);
    const j = posIdxMap.get(mB);
    if (i !== undefined && j !== undefined) {
      edgeIdxPairs.push({ i, j, sim: e.similarity });
    }
  }

  const centerArrIdx = posIdxMap.get(centerIdx)!;
  const fx = new Float64Array(count);
  const fy = new Float64Array(count);
  const fz = new Float64Array(count);

  // 70 iterations of 3D spring-repulsion relaxation
  for (let iter = 0; iter < 70; iter++) {
    fx.fill(0);
    fy.fill(0);
    fz.fill(0);
    const step = 0.14 * (1 - iter / 95);

    // Pairwise Coulomb repulsion so nodes never overlap
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        let dx = px[i] - px[j];
        let dy = py[i] - py[j];
        let dz = pz[i] - pz[j];
        const distSq = dx * dx + dy * dy + dz * dz + 0.25;
        const rep = 22.0 / distSq;
        const dist = Math.sqrt(distSq);
        dx /= dist;
        dy /= dist;
        dz /= dist;
        fx[i] += dx * rep;
        fy[i] += dy * rep;
        fz[i] += dz * rep;
        fx[j] -= dx * rep;
        fy[j] -= dy * rep;
        fz[j] -= dz * rep;
      }
    }

    // Spring attraction proportional to similarity
    for (const edge of edgeIdxPairs) {
      const { i, j, sim } = edge;
      const dx = px[j] - px[i];
      const dy = py[j] - py[i];
      const dz = pz[j] - pz[i];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
      const targetDist = 4.2 + (1 - Math.min(0.95, sim)) * 11.5;
      const force = (dist - targetDist) * (0.28 + sim * 0.55);
      const ux = (dx / dist) * force;
      const uy = (dy / dist) * force;
      const uz = (dz / dist) * force;
      fx[i] += ux;
      fy[i] += uy;
      fz[i] += uz;
      fx[j] -= ux;
      fy[j] -= uy;
      fz[j] -= uz;
    }

    // Gentle radial anchor to center based on simToCenter
    for (let i = 0; i < count; i++) {
      if (i === centerArrIdx) continue;
      const mIdx = nodeIndices[i];
      const meta = nodeMeta.get(mIdx)!;
      const desiredR = 5.5 + (1 - Math.min(0.95, meta.simToCenter)) * 20;
      const curR = Math.sqrt(px[i] * px[i] + py[i] * py[i] + pz[i] * pz[i]) + 1e-6;
      const radialPull = (desiredR - curR) * 0.16;
      fx[i] += (px[i] / curR) * radialPull;
      fy[i] += (py[i] / curR) * radialPull;
      fz[i] += (pz[i] / curR) * radialPull;

      px[i] += Math.max(-2.5, Math.min(2.5, fx[i] * step));
      py[i] += Math.max(-2.5, Math.min(2.5, fy[i] * step));
      pz[i] += Math.max(-2.5, Math.min(2.5, fz[i] * step));
    }

    // Keep center node pinned at origin
    px[centerArrIdx] = 0;
    py[centerArrIdx] = 0;
    pz[centerArrIdx] = 0;
  }

  const genreCounter = new Map<string, number>();
  const nodes: GraphNode[] = nodeIndices.map((mIdx, i) => {
    const mv = engine.movies[mIdx];
    const meta = nodeMeta.get(mIdx)!;
    const primaryGenre = mv.genres[0] ?? 'Unclassified';
    genreCounter.set(primaryGenre, (genreCounter.get(primaryGenre) || 0) + 1);

    const ratingCount = engine.movieCount[mIdx];
    const sizeBase = 0.42 + Math.min(1.0, Math.log1p(ratingCount) / 6.2) * 0.72;
    const nodeSize =
      meta.role === 'center'
        ? Math.max(1.25, sizeBase * 1.35)
        : meta.role === 'recommended' || meta.role === 'rated'
          ? sizeBase * 1.15
          : sizeBase;

    return {
      id: mv.movieId,
      title: mv.title,
      cleanTitle: mv.cleanTitle,
      year: mv.year,
      genres: mv.genres,
      primaryGenre,
      avgRating: Number(engine.movieMean[mIdx].toFixed(2)),
      ratingCount,
      x: Number(px[i].toFixed(3)),
      y: Number(py[i].toFixed(3)),
      z: Number(pz[i].toFixed(3)),
      role: meta.role,
      similarityToCenter: Number(meta.simToCenter.toFixed(4)),
      estimatedRating: recMap.get(mv.movieId),
      userRating: userRatingMap.get(mv.movieId),
      nodeSize: Number(nodeSize.toFixed(3)),
    };
  });

  const genreLegend = Array.from(genreCounter.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([genre, cnt]) => ({
      genre,
      color: getGenreColor(genre),
      count: cnt,
    }));

  return {
    centerMovieId,
    mode,
    nodes,
    edges,
    genreLegend,
  };
}
