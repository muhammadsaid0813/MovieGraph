import { ArrowUpRight, Compass } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMovieGraph } from '../context/MovieGraphContext';
import { translateGenre } from '../i18n/translations';
import { getGenreHex } from '../lib/genres';
import type { MovieSummary } from '../types/moviegraph';

interface MovieCardProps {
  movie: MovieSummary;
  userRating?: number | null;
  estimatedRating?: number | null;
  similarityScore?: number | null;
  subtitleNote?: string;
  onInspect: (movieId: number) => void;
}

export function MovieCard({
  movie,
  userRating,
  estimatedRating,
  similarityScore,
  subtitleNote,
  onInspect,
}: MovieCardProps) {
  const navigate = useNavigate();
  const { lang, t } = useMovieGraph();
  const c1 = getGenreHex(movie.genres[0] ?? 'Drama');
  const c2 = getGenreHex(movie.genres[1] ?? movie.genres[0] ?? 'Sci-Fi');

  const angle = ((movie.movieId * 47) % 180) - 90;
  const ringScale = 0.72 + ((movie.movieId * 13) % 28) / 100;

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#0E1320] transition-colors hover:border-white/20 hover:bg-[#13192B]">
      {/* Abstract procedural genre visual header (no external images/posters) */}
      <button
        type="button"
        onClick={() => onInspect(movie.movieId)}
        className="relative block h-24 w-full overflow-hidden rounded-t-xl border-b border-white/10 text-left focus-visible:outline-2 focus-visible:outline-violet-400"
        style={{
          background: `radial-gradient(circle at 80% 25%, ${c1}2b 0%, ${c2}14 45%, #0B0F1A 100%)`,
        }}
      >
        <svg
          viewBox="0 0 320 96"
          className="h-full w-full opacity-80 transition-transform duration-300 group-hover:scale-105"
          aria-hidden="true"
        >
          <g transform={`translate(245 48) rotate(${angle}) scale(${ringScale})`}>
            <circle cx="0" cy="0" r="36" fill="none" stroke={c1} strokeOpacity="0.4" strokeWidth="1" />
            <ellipse
              cx="0"
              cy="0"
              rx="48"
              ry="16"
              fill="none"
              stroke={c2}
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <circle cx="0" cy="0" r="5" fill={c1} fillOpacity="0.85" />
            <circle cx="36" cy="0" r="3" fill={c2} fillOpacity="0.9" />
          </g>
          <line x1="20" y1="74" x2="150" y2="74" stroke={c1} strokeOpacity="0.35" strokeWidth="1.5" />
        </svg>

        <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] tabular-nums text-slate-300">
            {movie.year ? `${movie.year}` : t.common.catalog} · #{movie.movieId}
          </span>
          {estimatedRating !== undefined && estimatedRating !== null ? (
            <span className="font-mono text-xs font-semibold tabular-nums text-amber-300">
              {t.common.estRating(estimatedRating.toFixed(2))}
            </span>
          ) : userRating ? (
            <span className="font-mono text-xs font-semibold tabular-nums text-violet-300">
              {t.common.yourRating(userRating.toFixed(1))}
            </span>
          ) : (
            <span className="font-mono text-xs tabular-nums text-slate-300">
              {movie.avgRating.toFixed(2)} ★ ({movie.ratingCount})
            </span>
          )}
        </div>
      </button>

      {/* Card body */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <button
            type="button"
            onClick={() => onInspect(movie.movieId)}
            className="text-left focus-visible:outline-none"
          >
            <h3 className="font-display text-base font-semibold leading-snug text-slate-100 group-hover:text-violet-300 transition-colors line-clamp-2">
              {movie.cleanTitle}
            </h3>
          </button>

          {/* Zero-pill metadata */}
          <p className="mt-1.5 text-xs text-slate-400 truncate">
            {movie.genres
              .slice(0, 3)
              .map((g) => translateGenre(g, lang))
              .join(' · ')}
          </p>

          {subtitleNote && (
            <p className="mt-2.5 text-xs leading-relaxed text-slate-300 line-clamp-2">
              {subtitleNote}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
          <span className="font-mono tabular-nums text-slate-400">
            {similarityScore !== undefined && similarityScore !== null
              ? t.common.matchPct((similarityScore * 100).toFixed(0))
              : t.common.avgAndCount(movie.avgRating.toFixed(2), movie.ratingCount)}
          </span>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/universe?movie=${movie.movieId}`)}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
              title={t.common.open3DTitle}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>3D</span>
            </button>
            <button
              type="button"
              onClick={() => onInspect(movie.movieId)}
              className="inline-flex items-center gap-1 font-medium text-violet-300 hover:text-violet-200 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{t.common.inspect}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
