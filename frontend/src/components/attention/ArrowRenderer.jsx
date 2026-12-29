import React from 'react';

const COLOR_HEX = {
  blue: '#7C4A21',
  green: '#15803D',
  red: '#B91C1C',
  amber: '#B45309',
};

/**
 * Renders straight, curved, or double-headed arrows connecting two semantic targets
 * in overlay coordinates.
 */
export const ArrowRenderer = React.memo(function ArrowRenderer({
  arrows = [],
  containerWidth,
  containerHeight,
}) {
  if (!arrows.length || !containerWidth || !containerHeight) return null;

  return (
    <svg
      aria-hidden="true"
      width={containerWidth}
      height={containerHeight}
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    >
      <defs>
        {Object.entries(COLOR_HEX).map(([name, hex]) => (
          <React.Fragment key={name}>
            <marker
              id={`arrow-end-${name}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={hex} />
            </marker>
            <marker
              id={`arrow-start-${name}`}
              viewBox="0 0 10 10"
              refX="2"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 10 1.5 L 1 5 L 10 8.5 z" fill={hex} />
            </marker>
          </React.Fragment>
        ))}
      </defs>

      {arrows.map((arrow) => {
        const {
          id,
          fromPoint,
          toPoint,
          variant = 'curved', // 'straight' | 'curved' | 'double'
          color = 'blue',
          label = '',
          progress = 1,
        } = arrow;

        if (!fromPoint || !toPoint) return null;
        const colorKey = COLOR_HEX[color] ? color : 'blue';
        const strokeHex = COLOR_HEX[colorKey];

        let d = '';
        let labelPos = {
          x: (fromPoint.x + toPoint.x) / 2,
          y: (fromPoint.y + toPoint.y) / 2,
        };

        if (variant === 'straight' || variant === 'double') {
          d = `M ${fromPoint.x} ${fromPoint.y} L ${toPoint.x} ${toPoint.y}`;
        } else {
          const mx = (fromPoint.x + toPoint.x) / 2;
          const my = (fromPoint.y + toPoint.y) / 2;
          const dx = toPoint.x - fromPoint.x;
          const dy = toPoint.y - fromPoint.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const curveOffset = Math.min(54, Math.max(24, dist * 0.22));
          const cx = mx - (dy / dist) * curveOffset;
          const cy = my + (dx / dist) * curveOffset;
          d = `M ${fromPoint.x} ${fromPoint.y} Q ${cx} ${cy} ${toPoint.x} ${toPoint.y}`;
          labelPos = {
            x: 0.25 * fromPoint.x + 0.5 * cx + 0.25 * toPoint.x,
            y: 0.25 * fromPoint.y + 0.5 * cy + 0.25 * toPoint.y,
          };
        }

        const dashOffset = Math.max(0, (1 - progress) * 100);

        return (
          <g key={id}>
            <path
              d={d}
              fill="none"
              stroke={strokeHex}
              strokeWidth="2.4"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={dashOffset}
              markerEnd={progress > 0.15 ? `url(#arrow-end-${colorKey})` : undefined}
              markerStart={
                variant === 'double' && progress > 0.15
                  ? `url(#arrow-start-${colorKey})`
                  : undefined
              }
            />
            {label && progress > 0.4 && (
              <g transform={`translate(${labelPos.x}, ${labelPos.y})`}>
                <rect
                  x="-42"
                  y="-12"
                  width="84"
                  height="22"
                  rx="6"
                  fill="#FAF6EE"
                  stroke={strokeHex}
                  strokeWidth="1.2"
                />
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={strokeHex}
                  className="font-ui"
                >
                  {label}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
});
