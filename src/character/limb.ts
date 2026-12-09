export type LimbPoint = [number, number];
export type ArmCurve = { start: LimbPoint; control: LimbPoint; end: LimbPoint };

/** The actual quadratic control used by Character's arms and legs. */
export const limbControl = (a: LimbPoint, b: LimbPoint, bend: number, side: number): LimbPoint => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len;
  if (nx * side + ny * 0.35 < 0) { nx = -nx; ny = -ny; }
  return [(a[0] + b[0]) / 2 + nx * bend, (a[1] + b[1]) / 2 + ny * bend];
};

export const limbPath = (a: LimbPoint, b: LimbPoint, bend: number, side: number): string => {
  const c = limbControl(a, b, bend, side);
  return `M ${a[0]} ${a[1]} Q ${c[0]} ${c[1]} ${b[0]} ${b[1]}`;
};

export const curvePath = ({ start: a, control: c, end: b }: ArmCurve): string =>
  `M ${a[0]} ${a[1]} Q ${c[0]} ${c[1]} ${b[0]} ${b[1]}`;

/**
 * 2-bone analytical IK joint solver for articulated legs (thigh + shin) and bent arms.
 * Keeps upper/lower segments distinct so walking/running bends cleanly at the knee
 * instead of rotating a rigid stick around the hip.
 * `bendDir`: +1 bends forward (+x), -1 bends backward (-x).
 */
export const solveJoint2Bone = (
  root: LimbPoint,
  end: LimbPoint,
  l1: number,
  l2: number,
  bendDir: number,
): LimbPoint => {
  const dx = end[0] - root[0], dy = end[1] - root[1];
  const rawD = Math.hypot(dx, dy) || 1e-4;
  const maxD = Math.max(1e-3, (l1 + l2) * 0.992);
  const minD = Math.max(4, Math.abs(l1 - l2) + 2);
  const d = Math.min(maxD, Math.max(minD, rawD));
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const along = l1 * cosA;
  const perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const ux = dx / rawD, uy = dy / rawD;
  // Choose perpendicular pointing in bendDir along x
  let px = -uy, py = ux;
  if (px * bendDir < 0) { px = -px; py = -py; }
  return [root[0] + ux * along + px * perp, root[1] + uy * along + py * perp];
};

/** Smooth rounded knee/elbow path connecting root -> joint -> end. */
export const jointedLimbPath = (root: LimbPoint, joint: LimbPoint, end: LimbPoint): string => {
  // Subtle rounding right around the joint so the bend looks organic, not sharp jagged
  const a1x = root[0] + (joint[0] - root[0]) * 0.84;
  const a1y = root[1] + (joint[1] - root[1]) * 0.84;
  const a2x = joint[0] + (end[0] - joint[0]) * 0.16;
  const a2y = joint[1] + (end[1] - joint[1]) * 0.16;
  return `M ${root[0].toFixed(1)} ${root[1].toFixed(1)} L ${a1x.toFixed(1)} ${a1y.toFixed(1)} Q ${joint[0].toFixed(1)} ${joint[1].toFixed(1)} ${a2x.toFixed(1)} ${a2y.toFixed(1)} L ${end[0].toFixed(1)} ${end[1].toFixed(1)}`;
};
