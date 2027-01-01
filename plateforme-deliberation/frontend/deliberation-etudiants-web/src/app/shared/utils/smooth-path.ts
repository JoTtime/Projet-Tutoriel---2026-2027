/**
 * Smooth curve through points (Catmull-Rom spline turned into cubic Béziers).
 * Points are [x, y] in the SVG coordinates; `close` adds the area down to `baseline`.
 */
export function smoothPath(points: readonly (readonly [number, number])[], close = false, baseline = 100): string {
  if (points.length === 0) {
    return '';
  }
  let d = `M${points[0][0]},${points[0][1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const flatZero = p1[1] === baseline && p2[1] === baseline;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = flatZero ? baseline : Math.min(baseline, Math.max(0, p1[1] + (p2[1] - p0[1]) / 6));
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = flatZero ? baseline : Math.min(baseline, Math.max(0, p2[1] - (p3[1] - p1[1]) / 6));
    d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0]},${p2[1].toFixed(2)}`;
  }
  if (close) {
    const last = points[points.length - 1][0];
    d += ` L${last},${baseline} L${points[0][0]},${baseline} Z`;
  }
  return d;
}
