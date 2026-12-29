import React from 'react';

/**
 * Spotlight overlay dimming surrounding notebook content while highlighting a target
 * semantic region with a soft warm halo.
 */
export const Spotlight = React.memo(function Spotlight({
  rect,
  containerWidth,
  containerHeight,
  visible = false,
  padding = 10,
}) {
  if (!visible || !rect || !containerWidth || !containerHeight) return null;

  const rx = Math.max(0, rect.x - padding);
  const ry = Math.max(0, rect.y - padding);
  const rw = rect.width + padding * 2;
  const rh = rect.height + padding * 2;
  const maskId = 'edunotes-spotlight-mask';

  return (
    <svg
      aria-hidden="true"
      width={containerWidth}
      height={containerHeight}
      className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
    >
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width={containerWidth} height={containerHeight} fill="white" />
          <rect x={rx} y={ry} width={rw} height={rh} rx="12" ry="12" fill="black" />
        </mask>
      </defs>

      <rect
        x="0"
        y="0"
        width={containerWidth}
        height={containerHeight}
        fill="rgba(28, 24, 16, 0.22)"
        mask={`url(#${maskId})`}
      />
      <rect
        x={rx}
        y={ry}
        width={rw}
        height={rh}
        rx="12"
        ry="12"
        fill="none"
        stroke="#D97706"
        strokeWidth="2.2"
        strokeDasharray="6 4"
      />
    </svg>
  );
});
