export type ScreenPoint = readonly [number, number];

/** Spatial visibility, including a covered subject's location. Coverage by a
 * blanket must never be confused with leaving the frame. */
export const pointsInFrame = (points: readonly ScreenPoint[], width: number, height: number, padding = 12): boolean =>
  points.length > 0 && points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && x >= padding && y >= padding && x <= width - padding && y <= height - padding);

export const circleInFrame = (center: ScreenPoint, radius: number, width: number, height: number, padding = 12): boolean =>
  Number.isFinite(radius) && radius > 0 && pointsInFrame([[center[0] - radius, center[1] - radius], [center[0] + radius, center[1] + radius]], width, height, padding);
