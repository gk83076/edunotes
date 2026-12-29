import React, { useEffect, useMemo, useRef } from 'react';
import rough from 'roughjs';
import {
  ANNOTATION_COLORS,
  buildPrimitiveGeometry,
  createCoordinateMapper,
  DEFAULT_DIAGRAM_SIZE,
} from '../../engine/DiagramEngine.js';
import { useNotebookStore } from '../../store/notebookStore.js';

const roughGenerator = rough.generator();

function generateRoughPaths(primitive, geom) {
  const stroke = geom.color;
  const baseOpts = {
    stroke,
    strokeWidth: primitive.kind === 'chord' || primitive.kind === 'perpendicular' ? 2.4 : 1.9,
    roughness: 0.9,
    bowing: 0.7,
    seed: hashSeed(primitive.semantic_id),
  };

  if (primitive.params?.dashed) {
    baseOpts.strokeLineDash = [6, 5];
  }

  switch (primitive.kind) {
    case 'circle': {
      const drawable = roughGenerator.circle(geom.center.x, geom.center.y, geom.r * 2, {
        ...baseOpts,
        roughness: 0.75,
      });
      return roughGenerator.toPaths(drawable);
    }
    case 'line':
    case 'segment':
    case 'chord':
    case 'tangent':
    case 'perpendicular': {
      const drawable = roughGenerator.line(geom.p1.x, geom.p1.y, geom.p2.x, geom.p2.y, baseOpts);
      return roughGenerator.toPaths(drawable);
    }
    case 'polygon':
    case 'triangle': {
      const pts = geom.pts.map((p) => [p.x, p.y]);
      const drawable = roughGenerator.polygon(pts, {
        ...baseOpts,
        fill: geom.fill,
        fillStyle: 'hachure',
        hachureAngle: 55,
        hachureGap: 10,
        fillWeight: 0.8,
      });
      return roughGenerator.toPaths(drawable);
    }
    default:
      return null;
  }
}

function hashSeed(str = '') {
  let h = 17;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) % 100000;
  }
  return Math.max(1, h);
}

/**
 * Renders an SVG + Rough.js geometric diagram with deterministic semantic IDs
 * and progressive draw-in per primitive.
 */
function sanitizeSvgMarkup(svgStr = '') {
  return String(svgStr)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export const DiagramRenderer = React.memo(function DiagramRenderer({
  diagramId,
  bounds,
  primitives = [],
  primitiveSchedule = new Map(), // Map<semantic_id, { visible, progress }>
  rawSvg = null,
  caption = null,
}) {
  const mapper = useMemo(
    () => createCoordinateMapper(bounds, DEFAULT_DIAGRAM_SIZE),
    [bounds],
  );

  const builtPrimitives = useMemo(() => {
    return primitives
      .map((prim) => {
        try {
          const geom = buildPrimitiveGeometry(prim, mapper);
          if (!geom) return null;
          const roughPaths = generateRoughPaths(prim, geom);
          return { prim, geom, roughPaths };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }, [primitives, mapper]);

  if (primitives.length === 0 && rawSvg) {
    const safeSvg = sanitizeSvgMarkup(rawSvg);
    return (
      <div
        data-semantic-id={diagramId}
        className="my-2 w-full overflow-hidden rounded-xl border border-stone-300/80 bg-[#FDFBF6] p-2.5 shadow-xs dark:border-[#4A3B2F] dark:bg-[#EDE3D2] sm:my-0"
      >
        <div
          className="mx-auto flex w-full max-w-[540px] items-center justify-center [&_svg]:h-auto [&_svg]:max-h-[340px] [&_svg]:w-full sm:[&_svg]:max-h-[400px]"
          dangerouslySetInnerHTML={{ __html: safeSvg }}
        />
        {caption && (
          <p className="mt-1.5 text-center font-handwriting text-sm text-stone-700">
            {caption}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      data-semantic-id={diagramId}
      className="my-2 w-full overflow-hidden rounded-xl border border-stone-300/80 bg-[#FDFBF6] p-2.5 shadow-xs dark:border-[#4A3B2F] dark:bg-[#EDE3D2] sm:my-0"
    >
      <svg
        viewBox={`0 0 ${mapper.width} ${mapper.height}`}
        className="mx-auto block h-auto max-h-[340px] w-full max-w-[540px] select-none sm:max-h-[400px] lg:max-h-[calc(100dvh-220px)]"
        role="img"
        aria-label="Mathematical geometric construction diagram"
      >
        {builtPrimitives.map(({ prim, geom, roughPaths }) => {
          const sched = primitiveSchedule.get(prim.semantic_id) || {
            visible: true,
            progress: 1,
          };
          if (!sched.visible) return null;

          return (
            <DiagramPrimitive
              key={prim.semantic_id}
              primitive={prim}
              geom={geom}
              roughPaths={roughPaths}
              mapper={mapper}
              progress={sched.progress}
            />
          );
        })}
      </svg>
    </div>
  );
});

const DiagramPrimitive = React.memo(function DiagramPrimitive({
  primitive,
  geom,
  roughPaths,
  mapper,
  progress,
}) {
  const groupRef = useRef(null);
  const registerSemanticElement = useNotebookStore((s) => s.registerSemanticElement);

  useEffect(() => {
    const el = groupRef.current;
    if (el) {
      registerSemanticElement(primitive.semantic_id, el);
    }
    return () => registerSemanticElement(primitive.semantic_id, null);
  }, [primitive.semantic_id, registerSemanticElement]);

  if (primitive.kind === 'axes') {
    const origin = mapper.toSvg(0, 0);
    const xStart = mapper.toSvg(mapper.bounds.xMin, 0);
    const xEnd = mapper.toSvg(mapper.bounds.xMax, 0);
    const yStart = mapper.toSvg(0, mapper.bounds.yMin);
    const yEnd = mapper.toSvg(0, mapper.bounds.yMax);
    const step = primitive.params?.step || 1;
    const xTicks = [];
    for (let x = Math.ceil(mapper.bounds.xMin); x <= Math.floor(mapper.bounds.xMax); x += step) {
      if (x !== 0) xTicks.push(x);
    }
    const yTicks = [];
    for (let y = Math.ceil(mapper.bounds.yMin); y <= Math.floor(mapper.bounds.yMax); y += step) {
      if (y !== 0) yTicks.push(y);
    }

    return (
      <g
        ref={groupRef}
        data-semantic-id={primitive.semantic_id}
        style={{ opacity: Math.min(1, progress * 2) }}
      >
        {/* Subtle coordinate grid */}
        {xTicks.map((x) => {
          const p = mapper.toSvg(x, 0);
          return (
            <line
              key={`gx_${x}`}
              x1={p.x}
              y1={yEnd.y}
              x2={p.x}
              y2={yStart.y}
              stroke={ANNOTATION_COLORS.grid}
              strokeWidth="0.8"
            />
          );
        })}
        {yTicks.map((y) => {
          const p = mapper.toSvg(0, y);
          return (
            <line
              key={`gy_${y}`}
              x1={xStart.x}
              y1={p.y}
              x2={xEnd.x}
              y2={p.y}
              stroke={ANNOTATION_COLORS.grid}
              strokeWidth="0.8"
            />
          );
        })}

        {/* Main axes */}
        <line
          x1={xStart.x}
          y1={origin.y}
          x2={xEnd.x}
          y2={origin.y}
          stroke={ANNOTATION_COLORS.axis}
          strokeWidth="1.4"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={Math.max(0, (1 - progress) * 100)}
        />
        <line
          x1={origin.x}
          y1={yStart.y}
          x2={origin.x}
          y2={yEnd.y}
          stroke={ANNOTATION_COLORS.axis}
          strokeWidth="1.4"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={Math.max(0, (1 - progress) * 100)}
        />

        {/* Tick labels */}
        {xTicks.map((x) => {
          const p = mapper.toSvg(x, 0);
          return (
            <g key={`tx_${x}`}>
              <line x1={p.x} y1={p.y - 3} x2={p.x} y2={p.y + 3} stroke={ANNOTATION_COLORS.axis} />
              <text x={p.x} y={p.y + 15} textAnchor="middle" fontSize="11" fill="#64748B">
                {x}
              </text>
            </g>
          );
        })}
        {yTicks.map((y) => {
          const p = mapper.toSvg(0, y);
          return (
            <g key={`ty_${y}`}>
              <line x1={p.x - 3} y1={p.y} x2={p.x + 3} y2={p.y} stroke={ANNOTATION_COLORS.axis} />
              <text x={p.x - 10} y={p.y + 4} textAnchor="end" fontSize="11" fill="#64748B">
                {y}
              </text>
            </g>
          );
        })}
        <text x={xEnd.x - 8} y={origin.y - 8} fontSize="12" fontWeight="600" fill="#475569">
          x
        </text>
        <text x={origin.x + 10} y={yEnd.y + 10} fontSize="12" fontWeight="600" fill="#475569">
          y
        </text>
      </g>
    );
  }

  if (primitive.kind === 'point') {
    const scale = Math.min(1, progress * 1.6);
    const [dx, dy] = geom.labelOffset || [10, -10];
    return (
      <g ref={groupRef} data-semantic-id={primitive.semantic_id} style={{ opacity: scale }}>
        <circle
          cx={geom.pos.x}
          cy={geom.pos.y}
          r={4.5}
          fill={geom.color}
          stroke="#FDFBF6"
          strokeWidth="1.5"
        />
        {geom.label && (
          <text
            x={geom.pos.x + dx}
            y={geom.pos.y + dy}
            fontSize="16"
            fontWeight="700"
            fill={geom.color}
            stroke="#FDFBF6"
            strokeWidth="4"
            paintOrder="stroke"
            className="font-handwriting"
          >
            {geom.label}
          </text>
        )}
      </g>
    );
  }

  if (primitive.kind === 'angle_marker') {
    return (
      <g ref={groupRef} data-semantic-id={primitive.semantic_id}>
        <path
          d={geom.pathD}
          fill="none"
          stroke={geom.color}
          strokeWidth="2"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={Math.max(0, (1 - progress) * 100)}
        />
        {geom.label && progress > 0.5 && (
          <text x={geom.labelPos.x} y={geom.labelPos.y} fontSize="12" fill={geom.color}>
            {geom.label}
          </text>
        )}
      </g>
    );
  }

  if (primitive.kind === 'distance_marker') {
    return (
      <g
        ref={groupRef}
        data-semantic-id={primitive.semantic_id}
        style={{ opacity: Math.min(1, progress * 1.5) }}
      >
        <path
          d={geom.pathD}
          fill="none"
          stroke={geom.color}
          strokeWidth="1.6"
          strokeDasharray="4 4"
        />
        {geom.label && (
          <text
            x={geom.labelPos.x}
            y={geom.labelPos.y}
            textAnchor="middle"
            fontSize="15"
            fontWeight="700"
            fill={geom.color}
            stroke="#FDFBF6"
            strokeWidth="5"
            paintOrder="stroke"
            className="font-handwriting"
          >
            {geom.label}
          </text>
        )}
      </g>
    );
  }

  // Rough.js sketch paths (circle, chord, line, segment, perpendicular, polygon, triangle)
  if (roughPaths && roughPaths.length > 0) {
    return (
      <g ref={groupRef} data-semantic-id={primitive.semantic_id} data-path-d={geom.pathD || ''}>
        {roughPaths.map((rp, idx) => {
          const isFill = rp.fill && rp.fill !== 'none';
          return (
            <path
              key={idx}
              d={rp.d}
              fill={isFill ? rp.fill : 'none'}
              fillOpacity={isFill ? progress * 0.85 : undefined}
              stroke={rp.stroke || geom.color}
              strokeWidth={rp.strokeWidth || 2}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={isFill ? undefined : '100'}
              strokeDasharray={isFill ? undefined : primitive.params?.dashed ? '6 5' : '100'}
              strokeDashoffset={
                isFill || primitive.params?.dashed
                  ? undefined
                  : Math.max(0, (1 - progress) * 100)
              }
              style={
                primitive.params?.dashed
                  ? { opacity: progress }
                  : undefined
              }
            />
          );
        })}
      </g>
    );
  }

  // Fallback crisp SVG path (arc / curve)
  return (
    <g ref={groupRef} data-semantic-id={primitive.semantic_id} data-path-d={geom.pathD || ''}>
      <path
        d={geom.pathD}
        fill="none"
        stroke={geom.color}
        strokeWidth="2"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray="100"
        strokeDashoffset={Math.max(0, (1 - progress) * 100)}
      />
    </g>
  );
});
