import React from 'react';

/**
 * Animated SVG pointing hand with an extended index finger.
 * The fingertip anchor sits at (0, 0) in local coordinates so positioning at (x, y)
 * aligns the fingertip directly onto the target element or diagram point.
 */
export const HandPointer = React.memo(function HandPointer({
  x,
  y,
  angleDeg = -22,
  visible = false,
  label = null,
}) {
  if (!visible || x === null || y === null) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-30 transition-all duration-300 ease-out"
      style={{
        transform: `translate3d(${x}px, ${y}px, 0)`,
        opacity: visible ? 1 : 0,
      }}
    >
      <div
        className="origin-top-left transition-transform duration-300"
        style={{ transform: `rotate(${angleDeg}deg)` }}
      >
        <svg
          width="48"
          height="54"
          viewBox="0 0 48 54"
          className="-translate-x-[7px] -translate-y-[3px] drop-shadow-md"
        >
          {/* Extended index finger + hand silhouette */}
          <path
            d="M 8 4 C 5 4, 4 7, 4 11 L 4 28 C 4 28, 1 27, 1 32 C 1 37, 5 41, 10 44 C 15 47, 25 48, 31 44 C 37 40, 39 33, 38 25 C 37 21, 33 19, 30 22 L 30 18 C 30 15, 25 14, 23 17 L 23 15 C 23 12, 18 11, 15 15 L 15 10 C 15 6, 12 4, 8 4 Z"
            fill="#FDE6C4"
            stroke="#5B3A1D"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Subtle fingernail & knuckle lines */}
          <path
            d="M 7 7 C 8.5 6.5, 10.5 6.5, 11.5 7.5"
            fill="none"
            stroke="#D99B66"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M 15 21 L 15 27 M 23 22 L 23 28 M 30 25 L 30 30"
            fill="none"
            stroke="#B98050"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Subtle warm brown focus pulse ring at fingertip */}
          <circle
            cx="8"
            cy="4"
            r="5"
            fill="rgba(124, 74, 33, 0.2)"
            stroke="#7C4A21"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {label && (
        <span className="ml-4 mt-1 inline-block rounded-md bg-amber-800 px-2 py-0.5 text-[11px] font-medium text-white shadow-sm font-ui dark:bg-amber-600">
          {label}
        </span>
      )}
    </div>
  );
});
