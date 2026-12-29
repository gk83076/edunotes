import React from 'react';

/**
 * Animated SVG teacher pen / marker whose nib follows SVG drawing paths during
 * geometric constructions and disappears cleanly once complete.
 */
export const DrawingPen = React.memo(function DrawingPen({
  x,
  y,
  visible = false,
  color = '#7C4A21',
}) {
  if (!visible || x === null || y === null) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-30 will-change-transform"
      style={{
        transform: `translate3d(${x}px, ${y}px, 0)`,
      }}
    >
      <svg
        width="52"
        height="52"
        viewBox="0 0 52 52"
        className="-translate-x-[3px] -translate-y-[47px] drop-shadow-md"
      >
        {/* Nib tip sits precisely at (3, 47) */}
        <g transform="rotate(-12 3 47)">
          {/* Pen body */}
          <path
            d="M 10 34 L 36 4 C 39 1, 44 5, 41 9 L 15 39 Z"
            fill="#1E293B"
            stroke="#0F172A"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Accent collar matching ink color */}
          <path
            d="M 12 32 L 17 37 L 13 41 L 8 36 Z"
            fill={color}
          />
          {/* Tapered nib */}
          <path
            d="M 8 36 L 13 41 L 3 47 Z"
            fill="#F8FAFC"
            stroke="#334155"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="3.5" cy="46.5" r="1.8" fill={color} />
        </g>
      </svg>
    </div>
  );
});
