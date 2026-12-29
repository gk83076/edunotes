/**
 * Deterministic SVG + Rough.js geometry mapper and primitive builder.
 * Every diagram primitive receives a stable semantic_id and computes world-to-SVG
 * coordinates consistently across responsive viewports.
 */

export const DEFAULT_DIAGRAM_SIZE = {
  width: 540,
  height: 360,
  padding: 40,
};

export const ANNOTATION_COLORS = {
  primary: '#1F2430',
  blue: '#7C4A21',
  green: '#15803D',
  red: '#B91C1C',
  muted: '#78716C',
  grid: '#E6DFCC',
  axis: '#6B7280',
};

/**
 * Creates a deterministic world-to-SVG coordinate mapper preserving aspect ratio.
 */
export function createCoordinateMapper(bounds = {}, size = DEFAULT_DIAGRAM_SIZE) {
  const xMin = bounds.xMin ?? -4;
  const xMax = bounds.xMax ?? 4;
  const yMin = bounds.yMin ?? -4;
  const yMax = bounds.yMax ?? 4;
  const width = size.width ?? DEFAULT_DIAGRAM_SIZE.width;
  const height = size.height ?? DEFAULT_DIAGRAM_SIZE.height;
  const padding = size.padding ?? DEFAULT_DIAGRAM_SIZE.padding;

  const usableW = Math.max(40, width - padding * 2);
  const usableH = Math.max(40, height - padding * 2);
  const worldW = Math.max(0.001, xMax - xMin);
  const worldH = Math.max(0.001, yMax - yMin);

  // Uniform scale keeps circles circular and perpendicular lines genuinely 90 degrees
  const scale = Math.min(usableW / worldW, usableH / worldH);
  const renderedW = worldW * scale;
  const renderedH = worldH * scale;
  const offsetX = (width - renderedW) / 2;
  const offsetY = (height - renderedH) / 2;

  const toSvg = (x, y) => ({
    x: offsetX + (x - xMin) * scale,
    y: offsetY + (yMax - y) * scale,
  });

  const toSvgLength = (worldLen) => worldLen * scale;

  return {
    bounds: { xMin, xMax, yMin, yMax },
    width,
    height,
    scale,
    toSvg,
    toSvgLength,
  };
}

/**
 * Clips an infinite line passing through (x1, y1) and (x2, y2) to the diagram bounds.
 */
export function clipLineToBounds(x1, y1, x2, y2, bounds) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) {
    return { x1, y1, x2, y2 };
  }

  const candidates = [];
  const { xMin, xMax, yMin, yMax } = bounds;

  if (Math.abs(dx) > 1e-9) {
    for (const bx of [xMin, xMax]) {
      const t = (bx - x1) / dx;
      const py = y1 + t * dy;
      if (py >= yMin - 1e-6 && py <= yMax + 1e-6) {
        candidates.push([bx, py]);
      }
    }
  }

  if (Math.abs(dy) > 1e-9) {
    for (const by of [yMin, yMax]) {
      const t = (by - y1) / dy;
      const px = x1 + t * dx;
      if (px >= xMin - 1e-6 && px <= xMax + 1e-6) {
        candidates.push([px, by]);
      }
    }
  }

  if (candidates.length < 2) {
    return { x1, y1, x2, y2 };
  }

  // Pick the two furthest boundary intersections
  let bestPair = [candidates[0], candidates[1]];
  let maxDist = -1;
  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const dist = Math.hypot(
        candidates[i][0] - candidates[j][0],
        candidates[i][1] - candidates[j][1],
      );
      if (dist > maxDist) {
        maxDist = dist;
        bestPair = [candidates[i], candidates[j]];
      }
    }
  }

  return {
    x1: bestPair[0][0],
    y1: bestPair[0][1],
    x2: bestPair[1][0],
    y2: bestPair[1][1],
  };
}

/**
 * Computes SVG path strings for a primitive so both progressive stroke animation
 * and DrawingPen path-following can use exact deterministic geometry.
 */
export function buildPrimitiveGeometry(primitive, mapper) {
  const { kind, params = {} } = primitive;
  const color = ANNOTATION_COLORS[primitive.color] || primitive.color || ANNOTATION_COLORS.primary;

  switch (kind) {
    case 'circle': {
      const c = mapper.toSvg(params.cx ?? 0, params.cy ?? 0);
      const r = mapper.toSvgLength(params.r ?? 1);
      // Approximate circle path starting at rightmost point for stroke-dashoffset draw-in
      const pathD = [
        `M ${c.x + r} ${c.y}`,
        `A ${r} ${r} 0 1 0 ${c.x - r} ${c.y}`,
        `A ${r} ${r} 0 1 0 ${c.x + r} ${c.y}`,
      ].join(' ');
      return { kind, center: c, r, pathD, color, circumference: 2 * Math.PI * r };
    }

    case 'arc': {
      const c = mapper.toSvg(params.cx ?? 0, params.cy ?? 0);
      const r = mapper.toSvgLength(params.r ?? 1);
      const a1 = ((params.startAngleDeg ?? 0) * Math.PI) / 180;
      const a2 = ((params.endAngleDeg ?? 90) * Math.PI) / 180;
      const sx = c.x + r * Math.cos(a1);
      const sy = c.y - r * Math.sin(a1);
      const ex = c.x + r * Math.cos(a2);
      const ey = c.y - r * Math.sin(a2);
      const sweep = a2 >= a1 ? 0 : 1;
      const largeArc = Math.abs(params.endAngleDeg - params.startAngleDeg) > 180 ? 1 : 0;
      const pathD = `M ${sx} ${sy} A ${r} ${r} 0 ${largeArc} ${sweep} ${ex} ${ey}`;
      return { kind, center: c, r, pathD, color };
    }

    case 'line':
    case 'segment':
    case 'chord':
    case 'tangent':
    case 'perpendicular': {
      const raw = params.infinite
        ? clipLineToBounds(params.x1, params.y1, params.x2, params.y2, mapper.bounds)
        : { x1: params.x1, y1: params.y1, x2: params.x2, y2: params.y2 };
      const p1 = mapper.toSvg(raw.x1, raw.y1);
      const p2 = mapper.toSvg(raw.x2, raw.y2);
      const pathD = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
      const length = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      return { kind, p1, p2, pathD, length, color, dashed: Boolean(params.dashed) };
    }

    case 'polygon':
    case 'triangle': {
      const pts = (params.points || []).map(([wx, wy]) => mapper.toSvg(wx, wy));
      if (pts.length < 2) return { kind, pts: [], pathD: '', color };
      const pathD =
        pts.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ') + ' Z';
      return { kind, pts, pathD, color, fill: params.fill || 'rgba(29, 78, 216, 0.08)' };
    }

    case 'curve': {
      const pts = (params.points || []).map(([wx, wy]) => mapper.toSvg(wx, wy));
      if (pts.length < 2) return { kind, pts: [], pathD: '', color };
      const pathD = pts.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
      return { kind, pts, pathD, color };
    }

    case 'point': {
      const pos = mapper.toSvg(params.x ?? 0, params.y ?? 0);
      return {
        kind,
        pos,
        label: params.label || '',
        subLabel: params.subLabel || '',
        labelOffset: params.labelOffset || [10, -10],
        color,
      };
    }

    case 'angle_marker': {
      const v = mapper.toSvg(params.vertex[0], params.vertex[1]);
      const p1 = mapper.toSvg(params.p1[0], params.p1[1]);
      const p2 = mapper.toSvg(params.p2[0], params.p2[1]);
      const rPx = params.radiusPx ?? 16;

      const u1 = normalizeVec(p1.x - v.x, p1.y - v.y);
      const u2 = normalizeVec(p2.x - v.x, p2.y - v.y);

      if (params.rightAngle) {
        const a = { x: v.x + u1.x * rPx, y: v.y + u1.y * rPx };
        const corner = {
          x: v.x + (u1.x + u2.x) * rPx,
          y: v.y + (u1.y + u2.y) * rPx,
        };
        const b = { x: v.x + u2.x * rPx, y: v.y + u2.y * rPx };
        const pathD = `M ${a.x} ${a.y} L ${corner.x} ${corner.y} L ${b.x} ${b.y}`;
        return { kind, pathD, v, color };
      }

      const start = { x: v.x + u1.x * rPx, y: v.y + u1.y * rPx };
      const end = { x: v.x + u2.x * rPx, y: v.y + u2.y * rPx };
      const cross = u1.x * u2.y - u1.y * u2.x;
      const sweep = cross >= 0 ? 1 : 0;
      const pathD = `M ${start.x} ${start.y} A ${rPx} ${rPx} 0 0 ${sweep} ${end.x} ${end.y}`;
      const mid = normalizeVec(u1.x + u2.x, u1.y + u2.y);
      const labelPos = { x: v.x + mid.x * (rPx + 14), y: v.y + mid.y * (rPx + 14) };
      return { kind, pathD, v, label: params.label || '', labelPos, color };
    }

    case 'distance_marker': {
      const a = mapper.toSvg(params.p1[0], params.p1[1]);
      const b = mapper.toSvg(params.p2[0], params.p2[1]);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const offset = params.offsetPx ?? 18;
      const oa = { x: a.x + nx * offset, y: a.y + ny * offset };
      const ob = { x: b.x + nx * offset, y: b.y + ny * offset };
      const pathD = `M ${oa.x} ${oa.y} L ${ob.x} ${ob.y}`;
      const labelPos = {
        x: (oa.x + ob.x) / 2 + nx * 13,
        y: (oa.y + ob.y) / 2 + ny * 13,
      };
      return { kind, oa, ob, pathD, label: params.label || '', labelPos, color };
    }

    default:
      return { kind, color };
  }
}

function normalizeVec(x, y) {
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}
