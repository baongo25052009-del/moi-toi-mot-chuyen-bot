// One definition for drawing, interaction and framing checks. Bounds include
// the outline; interior is conservative and cannot certify visual occlusion.
export const BLANKET_GEOMETRY = {
  path: "M -150 0 C -150 -120 -110 -200 -45 -205 C -20 -228 25 -228 48 -205 C 110 -200 150 -120 150 0 C 100 16 45 -8 0 0 C -45 -8 -100 16 -150 0 Z",
  bounds: [[-154, -232], [154, -232], [154, 20], [-154, 20]],
  interior: [[-140, 0], [-130, -110], [-80, -185], [-35, -205], [35, -205], [80, -185], [130, -110], [140, 0]],
  pullEdge: [
    [[-150, 0], [-150, -120], [-110, -200], [-45, -205]],
    [[-45, -205], [-20, -228], [25, -228], [48, -205]],
    [[48, -205], [110, -200], [150, -120], [150, 0]],
  ],
} as const;

/** Distance to the actual curved pulling edge, in blanket drawing units. A
 * point in the middle of the cloth is not evidence of grasping its edge. */
export function blanketEdgeDistance(point: readonly [number, number]): number {
  if (!point.every(Number.isFinite)) return Infinity;
  let best = Infinity;
  for (const c of BLANKET_GEOMETRY.pullEdge) {
    let a: readonly [number, number] = c[0];
    for (let i = 1; i <= 64; i++) {
      const t = i / 64, u = 1 - t;
      const b = [0, 1].map((j) => u ** 3 * c[0][j] + 3 * u * u * t * c[1][j] + 3 * u * t * t * c[2][j] + t ** 3 * c[3][j]);
      const dx = b[0] - a[0], dy = b[1] - a[1], den = dx * dx + dy * dy;
      const s = den ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / den)) : 0;
      best = Math.min(best, Math.hypot(point[0] - a[0] - s * dx, point[1] - a[1] - s * dy));
      a = [b[0], b[1]];
    }
  }
  return best;
}
