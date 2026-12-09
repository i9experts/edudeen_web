import { useState } from 'react';
import { Star } from 'lucide-react';
import { clsx } from 'clsx';

interface StarRatingProps {
  value:      number;
  onChange?:  (v: number) => void;
  size?:      number;
  className?: string;
}

// Read-only when `onChange` is omitted; otherwise an interactive 1-5 picker
// (used both for displaying a review's rating and for submitting a new one).
export function StarRating({ value, onChange, size = 13, className }: StarRatingProps) {
  const [hovered, setHovered] = useState(0);
  const interactive = !!onChange;
  const display = interactive && hovered > 0 ? hovered : value;

  // Read-only: one labelled image ("4 out of 5 stars"). Picker: a radio group of real buttons, so it works with the
  // keyboard (Tab, then Enter/Space; arrows move the choice) and with screen readers.
  if (!interactive) {
    return (
      <span role="img" aria-label={`${value} out of 5 stars`} className={clsx('inline-flex items-center gap-[2px]', className)}>
        {[1, 2, 3, 4, 5].map(i => (
          <Star key={i} size={size} aria-hidden="true" className={i <= display ? 'text-brand-orange fill-brand-orange' : 'text-bone fill-bone'} />
        ))}
      </span>
    );
  }
  return (
    <span role="radiogroup" aria-label="Rating" className={clsx('inline-flex items-center gap-[2px]', className)}>
      {[1, 2, 3, 4, 5].map(i => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} ${i === 1 ? 'star' : 'stars'}`}
          tabIndex={value === i || (value === 0 && i === 1) ? 0 : -1}
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(0)}
          onClick={() => onChange?.(i)}
          onKeyDown={e => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); onChange?.(Math.min(5, (value || 0) + 1)); }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); onChange?.(Math.max(1, (value || 2) - 1)); }
          }}
          className="p-0 m-0 bg-transparent border-none cursor-pointer inline-flex rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange"
        >
          <Star size={size} aria-hidden="true" className={i <= display ? 'text-brand-orange fill-brand-orange' : 'text-bone fill-bone'} />
        </button>
      ))}
    </span>
  );
}
