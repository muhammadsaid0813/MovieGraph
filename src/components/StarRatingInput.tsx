import { Star, X } from 'lucide-react';
import { useState } from 'react';

interface StarRatingInputProps {
  value: number | null;
  onChange: (rating: number) => void;
  onClear?: () => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

export function StarRatingInput({
  value,
  onChange,
  onClear,
  size = 'md',
  disabled = false,
}: StarRatingInputProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const displayValue = hoverValue ?? value ?? 0;

  const starSizeClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const hitHeight = size === 'sm' ? 'h-8' : 'h-10';

  return (
    <div className="inline-flex items-center gap-2">
      <div
        className="inline-flex items-center"
        onMouseLeave={() => setHoverValue(null)}
        role="group"
        aria-label="Rate movie from 0.5 to 5.0 stars"
      >
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const full = displayValue >= starIndex;
          const half = !full && displayValue >= starIndex - 0.5;

          return (
            <div
              key={starIndex}
              className={`relative inline-flex items-center justify-center px-0.5 ${hitHeight}`}
            >
              {/* Left half = starIndex - 0.5 */}
              <button
                type="button"
                disabled={disabled}
                aria-label={`Rate ${starIndex - 0.5} stars`}
                onMouseEnter={() => setHoverValue(starIndex - 0.5)}
                onClick={() => onChange(starIndex - 0.5)}
                className="absolute inset-y-0 left-0 w-1/2 z-10 cursor-pointer disabled:cursor-not-allowed"
              />
              {/* Right half = starIndex */}
              <button
                type="button"
                disabled={disabled}
                aria-label={`Rate ${starIndex} stars`}
                onMouseEnter={() => setHoverValue(starIndex)}
                onClick={() => onChange(starIndex)}
                className="absolute inset-y-0 right-0 w-1/2 z-10 cursor-pointer disabled:cursor-not-allowed"
              />

              <div className={`relative ${starSizeClass} pointer-events-none`}>
                <Star className={`${starSizeClass} text-slate-700`} />
                {full && (
                  <Star
                    className={`${starSizeClass} absolute inset-0 fill-amber-400 text-amber-400`}
                  />
                )}
                {half && (
                  <div className="absolute inset-0 overflow-hidden w-1/2">
                    <Star
                      className={`${starSizeClass} fill-amber-400 text-amber-400`}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <span className="min-w-[2.4rem] font-mono text-xs tabular-nums text-slate-300">
        {displayValue > 0 ? displayValue.toFixed(1) : '—'}
      </span>

      {value !== null && value > 0 && onClear && (
        <button
          type="button"
          onClick={onClear}
          title="Remove rating"
          aria-label="Remove rating"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
