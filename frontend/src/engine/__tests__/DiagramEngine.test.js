import { describe, expect, it } from 'vitest';
import { buildPrimitiveGeometry, createCoordinateMapper } from '../DiagramEngine.js';

describe('DiagramEngine', () => {
  it('maps Cartesian world coordinates uniformly into SVG space with y inverted', () => {
    const mapper = createCoordinateMapper(
      { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
      { width: 400, height: 400, padding: 40 },
    );

    const origin = mapper.toSvg(0, 0);
    expect(origin.x).toBeCloseTo(200, 5);
    expect(origin.y).toBeCloseTo(200, 5);

    const topRight = mapper.toSvg(2, 2);
    expect(topRight.x).toBeCloseTo(360, 5);
    expect(topRight.y).toBeCloseTo(40, 5);
  });

  it('clips infinite lines cleanly to diagram bounds and generates valid SVG paths', () => {
    const mapper = createCoordinateMapper({ xMin: -3, xMax: 3, yMin: -3, yMax: 3 });
    const geom = buildPrimitiveGeometry(
      {
        semantic_id: 'line_ab',
        kind: 'line',
        color: 'blue',
        params: { x1: 0, y1: 1, x2: 1, y2: 0, infinite: true },
      },
      mapper,
    );

    expect(geom.pathD.startsWith('M ')).toBe(true);
    expect(geom.length).toBeGreaterThan(100);
  });
});
