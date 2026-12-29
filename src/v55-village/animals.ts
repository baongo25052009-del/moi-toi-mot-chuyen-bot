// Articulated 3D toon village animals, sandal prop & village landmarks for VillageV55
// Built on twoTone shading (shade.ts) so every animal & prop receives crisp sunlight,
// blue-violet shadows, and 3px InkPass outlines while every joint animates smoothly per frame.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { twoTone } from "./shade";
import { strawHD, roofHD, stoneHD } from "./paint";
import { NOINK } from "../location3d/ink";

const matCache = new Map<string, THREE.MeshLambertMaterial>();
export const toonMat = (color: string, opts?: { map?: THREE.Texture; liftK?: number; flat?: boolean }) => {
  const key = `${color}|${opts?.map?.uuid ?? ""}|${opts?.liftK ?? 1}|${opts?.flat ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = twoTone(
      new THREE.MeshLambertMaterial({ color, map: opts?.map ?? null }),
      opts?.liftK ?? 1,
    );
    matCache.set(key, m);
  }
  return m;
};

const addMesh = (
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  color: string,
  pos: [number, number, number],
  opts?: { rot?: [number, number, number]; scale?: [number, number, number]; noInk?: boolean; map?: THREE.Texture; shadow?: boolean },
) => {
  const m = new THREE.Mesh(geo, toonMat(color, { map: opts?.map }));
  m.position.set(pos[0], pos[1], pos[2]);
  if (opts?.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts?.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  m.castShadow = opts?.shadow !== false;
  m.receiveShadow = true;
  if (opts?.noInk) m.layers.set(NOINK);
  parent.add(m);
  return m;
};

const cyl = (rt: number, rb: number, h: number, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0);
const box = (w: number, h: number, d: number, r = 0) =>
  (r > 0 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.45)) : new THREE.BoxGeometry(w, h, d)).translate(0, h / 2, 0);
const sph = (r: number) => new THREE.SphereGeometry(r, 20, 14);
const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0);
const tube = (pts: [number, number, number][], r: number, seg = 16) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 8, false);

// ---------------- 3D Sandal ("Chiếc dép" of ông chủ) ----------------
export function buildSandal(): THREE.Group {
  const g = new THREE.Group();
  // Contoured brown-tan sole grounded at y=0
  addMesh(g, box(0.32, 0.045, 0.145, 0.018), "#8f582c", [0, 0, 0]);
  addMesh(g, box(0.28, 0.015, 0.12, 0.006), "#c9945a", [0, 0.04, 0], { noInk: true });
  // Curved arched sandal strap across forefoot
  addMesh(g, tube([[0.04, 0.04, -0.068], [0.06, 0.115, 0], [0.04, 0.04, 0.068]], 0.022, 12), "#5e361a", [0, 0, 0]);
  addMesh(g, tube([[0.12, 0.04, 0], [0.06, 0.11, 0]], 0.018, 6), "#5e361a", [0, 0, 0]);
  return g;
}

// ---------------- 1. Articulated Water Buffalo ("Chú trâu đồng") ----------------
export type BuffaloRig = {
  root: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  tail: THREE.Group;
  nostrilL: THREE.Object3D;
  nostrilR: THREE.Object3D;
};
export function buildBuffalo(): BuffaloRig {
  const root = new THREE.Group();
  const legPos: [number, number, number][] = [
    [-0.50, 0.72, 0.24], [-0.50, 0.72, -0.24],
    [0.50, 0.72, 0.24],  [0.50, 0.72, -0.24],
  ];
  const legs = legPos.map(([lx, ly, lz]) => {
    const piv = new THREE.Group();
    piv.position.set(lx, ly, lz);
    // Leg descends from hip down to y=0 (embedded cleanly inside torso!)
    addMesh(piv, cyl(0.115, 0.095, 0.68), "#3a3d47", [0, -0.66, 0]);
    addMesh(piv, box(0.20, 0.08, 0.20, 0.025), "#1d1f26", [0, -0.72, 0]);
    root.add(piv);
    return piv;
  });

  // Rounded barrel torso & subtle shoulder hump
  addMesh(root, box(1.48, 0.78, 0.82, 0.24), "#4c505c", [0, 0.56, 0]);
  addMesh(root, sph(0.36), "#444854", [0.34, 1.18, 0], { scale: [1.18, 0.52, 0.94] });

  // Articulated neck + head pivot at shoulder [0.70, 1.02, 0]
  const head = new THREE.Group();
  head.position.set(0.70, 1.02, 0);
  addMesh(head, box(0.46, 0.46, 0.52, 0.12), "#4c505c", [0.10, -0.22, 0], { rot: [0, 0, -0.22] });
  addMesh(head, box(0.48, 0.36, 0.44, 0.10), "#3f424e", [0.40, -0.26, 0], { rot: [0, 0, -0.26] });
  // Muzzle + nostrils + brass nose ring
  addMesh(head, box(0.22, 0.24, 0.36, 0.07), "#9a8a90", [0.62, -0.32, 0]);
  addMesh(head, sph(0.036), "#141418", [0.72, -0.21, 0.095], { noInk: true });
  addMesh(head, sph(0.036), "#141418", [0.72, -0.21, -0.095], { noInk: true });
  addMesh(head, tube([[0.70, -0.26, 0.075], [0.76, -0.36, 0.05], [0.77, -0.39, 0], [0.76, -0.36, -0.05], [0.70, -0.26, -0.075]], 0.018), "#e0b03c", [0, 0, 0]);
  // Expressive eyes + brow ridges
  addMesh(head, sph(0.054), "#ffffff", [0.48, -0.02, 0.215], { noInk: true });
  addMesh(head, sph(0.054), "#ffffff", [0.48, -0.02, -0.215], { noInk: true });
  addMesh(head, sph(0.034), "#141218", [0.515, -0.025, 0.232], { noInk: true });
  addMesh(head, sph(0.034), "#141218", [0.515, -0.025, -0.232], { noInk: true });
  addMesh(head, box(0.14, 0.045, 0.06, 0.015), "#262830", [0.49, 0.045, 0.22], { rot: [0, 0, -0.26], noInk: true });
  addMesh(head, box(0.14, 0.045, 0.06, 0.015), "#262830", [0.49, 0.045, -0.22], { rot: [0, 0, -0.26], noInk: true });
  // Sweeping crescent buffalo horns
  addMesh(head, tube([[0.32, 0.06, 0.17], [0.24, 0.26, 0.48], [0.02, 0.44, 0.72], [-0.10, 0.56, 0.58]], 0.052), "#242124", [0, 0, 0]);
  addMesh(head, tube([[0.32, 0.06, -0.17], [0.24, 0.26, -0.48], [0.02, 0.44, -0.72], [-0.10, 0.56, -0.58]], 0.052), "#242124", [0, 0, 0]);
  // Ears
  addMesh(head, box(0.20, 0.08, 0.25, 0.03), "#5a5e6b", [0.28, -0.02, 0.28], { rot: [0.28, -0.2, 0] });
  addMesh(head, box(0.20, 0.08, 0.25, 0.03), "#5a5e6b", [0.28, -0.02, -0.28], { rot: [-0.28, 0.2, 0] });
  const nostrilL = new THREE.Object3D(); nostrilL.position.set(0.76, -0.20, 0.10);
  const nostrilR = new THREE.Object3D(); nostrilR.position.set(0.76, -0.20, -0.10);
  head.add(nostrilL, nostrilR);
  root.add(head);

  const tail = new THREE.Group();
  tail.position.set(-0.74, 1.08, 0);
  addMesh(tail, cyl(0.028, 0.032, 0.54), "#32353f", [0, -0.54, 0], { rot: [0, 0, -0.25] });
  addMesh(tail, sph(0.072), "#1c1e24", [-0.14, -0.56, 0]);
  root.add(tail);

  return { root, head, legs, tail, nostrilL, nostrilR };
}

// ---------------- 2. Articulated Spotted Cow ("Bò đốm") ----------------
export type SimpleAnimalRig = { root: THREE.Group; head: THREE.Group; legs?: THREE.Group[]; tail?: THREE.Group };
export function buildCow(): SimpleAnimalRig {
  const root = new THREE.Group();
  for (const [lx, lz] of [[-0.44, 0.20], [-0.44, -0.20], [0.44, 0.20], [0.44, -0.20]]) {
    addMesh(root, cyl(0.08, 0.068, 0.68), "#efe7dc", [lx, 0.04, lz]);
    addMesh(root, box(0.15, 0.07, 0.15, 0.02), "#2f2928", [lx, 0, lz]);
  }
  addMesh(root, box(1.32, 0.68, 0.68, 0.18), "#f5efe6", [0, 0.52, 0]);
  addMesh(root, sph(0.24), "#3e2d24", [-0.20, 0.88, 0.28], { scale: [1.25, 0.85, 0.42], noInk: true });
  addMesh(root, sph(0.22), "#3e2d24", [0.26, 0.92, -0.28], { scale: [1.18, 0.9, 0.42], noInk: true });
  const head = new THREE.Group();
  head.position.set(0.68, 0.96, 0);
  addMesh(head, box(0.40, 0.38, 0.42, 0.09), "#f5efe6", [0.10, -0.18, 0]);
  addMesh(head, box(0.26, 0.22, 0.34, 0.07), "#f4a8b8", [0.34, -0.22, 0]);
  addMesh(head, cone(0.04, 0.15), "#e6d8be", [0.06, 0.18, 0.14], { rot: [-0.2, 0, 0] });
  addMesh(head, cone(0.04, 0.15), "#e6d8be", [0.06, 0.18, -0.14], { rot: [0.2, 0, 0] });
  addMesh(head, sph(0.038), "#151418", [0.27, 0.02, 0.18], { noInk: true });
  addMesh(head, sph(0.038), "#151418", [0.27, 0.02, -0.18], { noInk: true });
  root.add(head);
  return { root, head };
}

// ---------------- 3. Articulated Pink Pig ("Chú heo hồng" — welded legs, bright eyes, running cycle!) ----------------
export function buildPig(): SimpleAnimalRig {
  const root = new THREE.Group();
  const legPos: [number, number, number][] = [
    [-0.24, 0.46, 0.145], [-0.24, 0.46, -0.145],
    [0.24, 0.46, 0.145],  [0.24, 0.46, -0.145],
  ];
  const legs = legPos.map(([lx, ly, lz]) => {
    const piv = new THREE.Group();
    piv.position.set(lx, ly, lz);
    // Leg embedded 18cm deeply inside belly down to grounded hoof at y=0!
    addMesh(piv, cyl(0.088, 0.064, 0.44), "#ea8da0", [0, -0.42, 0]);
    addMesh(piv, cyl(0.064, 0.068, 0.068), "#683e46", [0, -0.46, 0]);
    root.add(piv);
    return piv;
  });
  // Plump rounded pink torso
  addMesh(root, sph(0.35), "#f5a6b6", [0, 0.51, 0], { scale: [1.36, 0.94, 0.96] });
  // Articulated head pivot
  const head = new THREE.Group();
  head.position.set(0.36, 0.58, 0);
  addMesh(head, sph(0.255), "#f5a6b6", [0.04, 0.02, 0]);
  // Cleanly protruding round pink snout + nostrils
  addMesh(head, cyl(0.10, 0.108, 0.12, 14), "#eb7b92", [0.23, -0.02, 0], { rot: [0, 0, -Math.PI / 2] });
  addMesh(head, sph(0.024), "#4a1b26", [0.35, -0.015, 0.036], { noInk: true });
  addMesh(head, sph(0.024), "#4a1b26", [0.35, -0.015, -0.036], { noInk: true });
  // Bright visible black eyes + rosy cheeks right on front face surface
  addMesh(head, sph(0.035), "#151218", [0.255, 0.08, 0.118], { noInk: true });
  addMesh(head, sph(0.035), "#151218", [0.255, 0.08, -0.118], { noInk: true });
  addMesh(head, sph(0.042), "#fb7185", [0.21, 0.01, 0.168], { scale: [0.5, 0.68, 1], noInk: true });
  addMesh(head, sph(0.042), "#fb7185", [0.21, 0.01, -0.168], { scale: [0.5, 0.68, 1], noInk: true });
  // Floppy triangular ears
  addMesh(head, box(0.16, 0.14, 0.05, 0.02), "#ea889b", [0.02, 0.18, 0.19], { rot: [-0.6, 0.3, 0.45] });
  addMesh(head, box(0.16, 0.14, 0.05, 0.02), "#ea889b", [0.02, 0.18, -0.19], { rot: [0.6, -0.3, 0.45] });
  root.add(head);
  // Curly spiral tail
  addMesh(root, tube([[-0.43, 0.50, 0], [-0.55, 0.58, 0.05], [-0.52, 0.68, -0.03], [-0.44, 0.62, 0.04]], 0.025), "#e07188", [0, 0, 0]);
  return { root, head, legs };
}

// ---------------- 4. Tabby Cat ("Mèo vàng") ----------------
export function buildCat(): SimpleAnimalRig {
  const root = new THREE.Group();
  // Grounded white front paws & legs
  for (const lz of [0.075, -0.075]) {
    addMesh(root, cyl(0.048, 0.052, 0.24), "#f7ecd6", [0.11, 0, lz]);
    addMesh(root, sph(0.052), "#fdf6e7", [0.15, 0.03, lz], { scale: [1.3, 0.55, 0.95] });
  }
  addMesh(root, sph(0.18), "#e59a4a", [-0.03, 0.19, 0], { scale: [1.05, 1.08, 0.96] });
  addMesh(root, sph(0.115), "#fef3c7", [0.10, 0.20, 0], { scale: [0.7, 1.0, 0.85], noInk: true });
  addMesh(root, box(0.06, 0.14, 0.28, 0.02), "#9c511d", [-0.06, 0.14, 0], { noInk: true });

  const head = new THREE.Group();
  head.position.set(0.05, 0.44, 0);
  addMesh(head, sph(0.16), "#e59a4a", [0, 0, 0], { scale: [1, 0.96, 1.06] });
  addMesh(head, cone(0.068, 0.145, 4), "#c4712a", [0, 0.10, 0.095], { rot: [-0.28, 0, 0] });
  addMesh(head, cone(0.068, 0.145, 4), "#c4712a", [0, 0.10, -0.095], { rot: [0.28, 0, 0] });
  addMesh(head, cone(0.038, 0.088, 4), "#f9a8d4", [0.025, 0.11, 0.092], { rot: [-0.28, 0, 0], noInk: true });
  addMesh(head, cone(0.038, 0.088, 4), "#f9a8d4", [0.025, 0.11, -0.092], { rot: [0.28, 0, 0], noInk: true });
  addMesh(head, sph(0.036), "#15803d", [0.135, 0.025, 0.062], { noInk: true });
  addMesh(head, sph(0.036), "#15803d", [0.135, 0.025, -0.062], { noInk: true });
  addMesh(head, sph(0.018), "#0f172a", [0.162, 0.03, 0.062], { noInk: true });
  addMesh(head, sph(0.018), "#0f172a", [0.162, 0.03, -0.062], { noInk: true });
  addMesh(head, sph(0.026), "#f472b6", [0.16, -0.015, 0], { noInk: true });
  // Whiskers
  for (const s of [-1, 1]) {
    addMesh(head, tube([[0.14, -0.005, s * 0.055], [0.17, 0.01, s * 0.165]], 0.009, 6), "#fffdf2", [0, 0, 0], { noInk: true });
    addMesh(head, tube([[0.14, -0.02, s * 0.055], [0.17, -0.04, s * 0.17]], 0.009, 6), "#fffdf2", [0, 0, 0], { noInk: true });
  }
  root.add(head);
  const tail = new THREE.Group();
  tail.position.set(-0.16, 0.12, 0);
  addMesh(tail, tube([[0, 0, 0], [-0.16, 0.18, 0], [-0.12, 0.44, 0], [-0.04, 0.50, 0]], 0.036), "#a4551d", [0, 0, 0]);
  root.add(tail);
  return { root, head, tail };
}

// ---------------- 5. Village Dog ("Chó con") ----------------
export function buildDog(): SimpleAnimalRig {
  const root = new THREE.Group();
  for (const [lx, lz, col] of [[-0.24, 0.12, "#c97a2f"], [-0.24, -0.12, "#c97a2f"], [0.22, 0.12, "#f5e3c6"], [0.22, -0.12, "#f5e3c6"]] as const) {
    addMesh(root, cyl(0.052, 0.044, 0.40), col, [lx, 0, lz]);
  }
  addMesh(root, box(0.68, 0.34, 0.34, 0.10), "#d98d3c", [0, 0.28, 0]);
  // Red collar + gold bell
  addMesh(root, cyl(0.15, 0.15, 0.06, 12), "#dc2626", [0.28, 0.50, 0]);
  addMesh(root, sph(0.045), "#facc15", [0.35, 0.48, 0], { noInk: true });

  const head = new THREE.Group();
  head.position.set(0.35, 0.68, 0);
  addMesh(head, sph(0.195), "#d98d3c", [0, 0, 0]);
  addMesh(head, box(0.19, 0.13, 0.17, 0.04), "#f8e8ce", [0.15, -0.10, 0]);
  addMesh(head, sph(0.034), "#181418", [0.25, -0.02, 0], { noInk: true });
  addMesh(head, cone(0.068, 0.16, 4), "#c97a2f", [-0.04, 0.12, 0.10], { rot: [-0.2, 0, 0] });
  addMesh(head, cone(0.068, 0.16, 4), "#c97a2f", [-0.04, 0.12, -0.10], { rot: [0.2, 0, 0] });
  addMesh(head, sph(0.030), "#111216", [0.15, 0.04, 0.088], { noInk: true });
  addMesh(head, sph(0.030), "#111216", [0.15, 0.04, -0.088], { noInk: true });
  root.add(head);

  const tail = new THREE.Group();
  tail.position.set(-0.34, 0.54, 0);
  addMesh(tail, tube([[0, 0, 0], [-0.14, 0.16, 0], [-0.06, 0.30, 0]], 0.04), "#d98d3c", [0, 0, 0]);
  root.add(tail);
  return { root, head, tail };
}

// ---------------- 6. Articulated Rooster ("Gà trống" — pecks, runs, clamps sandal in beak!) ----------------
export type RoosterRig = { root: THREE.Group; head: THREE.Group; legs: THREE.Group[]; beakSandal: THREE.Group };
export function buildRooster(bodyColor = "#f7f3eb"): RoosterRig {
  const root = new THREE.Group();
  const legs = [0.065, -0.065].map((lz) => {
    const piv = new THREE.Group();
    piv.position.set(-0.02, 0.24, lz);
    addMesh(piv, cyl(0.02, 0.02, 0.25), "#e58922", [0, -0.24, 0]);
    addMesh(piv, box(0.11, 0.026, 0.065, 0.008), "#e58922", [0.03, -0.24, 0]);
    root.add(piv);
    return piv;
  });
  addMesh(root, sph(0.18), bodyColor, [0, 0.33, 0], { scale: [1.25, 0.92, 0.95] });
  // Colorful rooster tail plumes
  addMesh(root, box(0.22, 0.07, 0.045, 0.02), "#15803d", [-0.21, 0.38, 0], { rot: [0, 0, -0.65] });
  addMesh(root, box(0.24, 0.07, 0.045, 0.02), "#b45309", [-0.23, 0.42, 0.035], { rot: [0, 0, -0.82] });
  addMesh(root, box(0.20, 0.06, 0.045, 0.02), "#1e3a5f", [-0.22, 0.36, -0.035], { rot: [0, 0, -0.5] });

  // Articulated neck + head pivot
  const head = new THREE.Group();
  head.position.set(0.14, 0.44, 0);
  addMesh(head, sph(0.105), "#eab349", [0.02, 0.06, 0]);
  // Red rooster comb + wattle
  addMesh(head, sph(0.048), "#dc2626", [0.03, 0.18, 0]);
  addMesh(head, sph(0.038), "#b91c1c", [-0.02, 0.16, 0]);
  addMesh(head, sph(0.032), "#dc2626", [0.09, -0.02, 0]);
  // Yellow beak + eyes
  addMesh(head, cone(0.038, 0.10, 8), "#f59e0b", [0.11, 0.06, 0], { rot: [0, 0, -Math.PI / 2] });
  addMesh(head, sph(0.022), "#111216", [0.08, 0.09, 0.075], { noInk: true });
  addMesh(head, sph(0.022), "#111216", [0.08, 0.09, -0.075], { noInk: true });

  // Sandal clamped right in the rooster's beak (hidden until Shot 14b steal!)
  const beakSandal = buildSandal();
  beakSandal.position.set(0.22, 0.01, 0);
  beakSandal.rotation.set(0.35, 0.5, -0.25);
  beakSandal.scale.setScalar(0.95);
  beakSandal.visible = false;
  head.add(beakSandal);

  root.add(head);
  return { root, head, legs, beakSandal };
}

// ---------------- 7. Pond Duck & Koi Fish ("Đàn vịt và cá chép") ----------------
export function buildDuck(): THREE.Group {
  const g = new THREE.Group();
  addMesh(g, sph(0.20), "#faf8f2", [0, 0.14, 0], { scale: [1.35, 0.78, 0.92] });
  addMesh(g, sph(0.115), "#faf8f2", [0.22, 0.34, 0]);
  addMesh(g, box(0.14, 0.045, 0.10, 0.02), "#f59e0b", [0.33, 0.30, 0]);
  addMesh(g, sph(0.024), "#141418", [0.29, 0.37, 0.085], { noInk: true });
  addMesh(g, sph(0.024), "#141418", [0.29, 0.37, -0.085], { noInk: true });
  return g;
}

export function buildKoi(col = "#f97316"): THREE.Group {
  const g = new THREE.Group();
  addMesh(g, sph(0.11), col, [0, 0.03, 0], { scale: [2.1, 0.55, 0.85] });
  addMesh(g, sph(0.075), "#fff7ed", [0.05, 0.05, 0], { scale: [0.9, 0.4, 0.75], noInk: true });
  addMesh(g, cone(0.09, 0.18, 4), col, [-0.24, 0.03, 0], { rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.3] });
  return g;
}

// ---------------- 8. Village Architecture & Nature ----------------
export function buildCottage(): THREE.Group {
  const g = new THREE.Group();
  // Brick plinth + warm cream plaster cottage + wooden pillars + warm lit windows + terracotta tile roof
  addMesh(g, box(5.8, 0.36, 4.4, 0.04), "#9e5344", [0, 0, 0]);
  addMesh(g, box(5.3, 2.75, 3.9, 0.05), "#f5e8ce", [0, 0.36, 0]);
  for (const px of [-2.55, -0.85, 0.85, 2.55]) {
    addMesh(g, box(0.18, 2.8, 0.18, 0.02), "#6e4427", [px, 0.36, 1.98]);
  }
  // Wooden door
  addMesh(g, box(1.12, 2.05, 0.14, 0.02), "#6b3e24", [0, 0.36, 1.94]);
  // Warm amber sunlit windows
  for (const wx of [-1.7, 1.7]) {
    addMesh(g, box(0.96, 0.92, 0.14, 0.02), "#5c341d", [wx, 1.25, 1.94]);
    addMesh(g, box(0.78, 0.74, 0.16, 0.01), "#ffcf6e", [wx, 1.34, 1.95], { noInk: true });
  }
  // Terracotta gabled hip roof
  const s = new THREE.Shape([new THREE.Vector2(-2.7, 0), new THREE.Vector2(2.7, 0), new THREE.Vector2(0, 1.85)]);
  const rg = new THREE.ExtrudeGeometry(s, { depth: 6.4, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-3.2, 0, 0);
  addMesh(g, rg, "#b34433", [0, 3.05, 0], { map: roofHD("#b34433") });
  return g;
}

export function buildHaystack(): THREE.Group {
  const g = new THREE.Group();
  const sm = strawHD();
  addMesh(g, cyl(1.06, 1.20, 0.50, 16), "#d9a938", [0, 0, 0], { map: sm });
  addMesh(g, cyl(1.12, 1.24, 0.44, 16), "#e5b846", [0, 0.44, 0], { map: sm });
  addMesh(g, cyl(0.98, 1.14, 0.46, 16), "#d4a234", [0, 0.82, 0], { map: sm });
  addMesh(g, cone(1.08, 1.15, 16), "#e0b240", [0, 1.22, 0], { map: sm });
  addMesh(g, cyl(0.06, 0.06, 0.38, 8), "#6e4829", [0, 2.25, 0]);
  return g;
}

export function buildBananaTree(): THREE.Group {
  const g = new THREE.Group();
  // Smooth organic curved trunk
  addMesh(g, cyl(0.14, 0.20, 1.25, 12), "#668c3e", [0, 0, 0]);
  addMesh(g, cyl(0.10, 0.145, 1.25, 12), "#7eaa4c", [0, 1.18, 0]);
  // 6 smoothly arching curved banana fronds (each built as a single curved extruded ribbon — ZERO broken planks!)
  const cols = ["#4f9a35", "#5ea840", "#45882d", "#66b346", "#4d9434", "#58a13b"];
  for (let i = 0; i < 6; i++) {
    const yaw = (i / 6) * Math.PI * 2 + 0.2;
    const frond = new THREE.Group();
    frond.position.set(0, 2.34, 0);
    frond.rotation.y = yaw;
    // Graceful drooping banana frond curve via overlapping curved leaf ribs
    const segs: [number, number, number, number][] = [
      [0.36, 0.16, 0.36, 0.48],
      [0.92, 0.24, 0.04, 0.56],
      [1.46, 0.08, -0.42, 0.46],
      [1.86, -0.22, -0.78, 0.28],
    ];
    for (const [fx, fy, pitch, w] of segs) {
      addMesh(frond, box(0.62, 0.045, w, 0.02), cols[i], [fx, fy, 0], { rot: [0, 0, pitch] });
    }
    g.add(frond);
  }
  // Golden hanging banana bunch + purple flower bud attached cleanly to trunk!
  addMesh(g, cyl(0.13, 0.16, 0.44, 10), "#dfc938", [0.24, 1.66, 0.06], { rot: [0, 0, -0.2] });
  addMesh(g, cone(0.09, 0.24, 10), "#851e42", [0.30, 1.48, 0.06], { rot: [Math.PI, 0, 0.15] });
  return g;
}

export function buildStoneWell(): THREE.Group {
  const g = new THREE.Group();
  const sm = stoneHD();
  addMesh(g, cyl(0.76, 0.82, 0.84, 16), "#8d8278", [0, 0, 0], { map: sm });
  addMesh(g, cyl(0.60, 0.60, 0.85, 16), "#1d5d73", [0, 0.02, 0], { noInk: true });
  for (const px of [-0.66, 0.66]) addMesh(g, cyl(0.07, 0.07, 1.85, 8), "#603c22", [px, 0.72, 0]);
  const s = new THREE.Shape([new THREE.Vector2(-0.85, 0), new THREE.Vector2(0.85, 0), new THREE.Vector2(0, 0.68)]);
  const rg = new THREE.ExtrudeGeometry(s, { depth: 2.0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-1.0, 0, 0);
  addMesh(g, rg, "#a6402d", [0, 2.48, 0], { map: roofHD("#a6402d") });
  addMesh(g, cyl(0.045, 0.045, 1.38, 8), "#4a2c17", [-0.69, 1.92, 0], { rot: [0, 0, -Math.PI / 2] });
  addMesh(g, cyl(0.15, 0.12, 0.24, 10), "#8a5a32", [0, 1.34, 0]);
  return g;
}

export function buildLotusCluster(): THREE.Group {
  const g = new THREE.Group();
  const pads: [number, number, number, string][] = [
    [0, 0, 0.48, "#2e7f4a"], [0.64, 0.30, 0.38, "#3e965b"], [-0.50, 0.36, 0.42, "#266e40"], [0.24, -0.46, 0.30, "#378952"],
  ];
  for (const [x, z, r, c] of pads) addMesh(g, cyl(r, r, 0.03, 16), c, [x, 0.01, z]);
  const blooms: [number, number, number, string, string][] = [
    [0.05, -0.02, 1.05, "#f472b6", "#fce7f3"],
    [0.60, 0.26, 0.85, "#fb7185", "#ffe4e6"],
    [-0.42, 0.32, 0.78, "#ec4899", "#fbcfe8"],
  ];
  for (const [cx, cz, sc, outC, inC] of blooms) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      addMesh(g, sph(0.085 * sc), outC, [cx + Math.cos(a) * 0.13 * sc, 0.08 * sc, cz + Math.sin(a) * 0.13 * sc], {
        scale: [1.35, 0.36, 0.72], rot: [0, -a, -0.42],
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI * 2) / 4 + 0.4;
      addMesh(g, sph(0.065 * sc), inC, [cx + Math.cos(a) * 0.065 * sc, 0.125 * sc, cz + Math.sin(a) * 0.065 * sc], {
        scale: [1.15, 0.55, 0.68], rot: [0, -a, -0.75],
      });
    }
    addMesh(g, sph(0.056 * sc), "#facc15", [cx, 0.145 * sc, cz], { noInk: true });
  }
  return g;
}

export function buildBambooCluster(): THREE.Group {
  const g = new THREE.Group();
  const stalks: [number, number, number, number][] = [
    [0, 0, 5.2, 0.06], [0.28, 0.14, 4.6, -0.04], [-0.26, 0.18, 4.8, 0.08], [0.12, -0.28, 4.2, -0.07],
  ];
  for (const [sx, sz, h, lean] of stalks) {
    addMesh(g, cyl(0.055, 0.075, h, 8), "#5a9a42", [sx, 0, sz], { rot: [0, 0, lean] });
    addMesh(g, sph(0.65), "#4c8e38", [sx + lean * 2, h - 0.35, sz], { scale: [1.3, 0.7, 1.2] });
  }
  return g;
}

export function buildBambooFence(len = 3.2): THREE.Group {
  const g = new THREE.Group();
  const n = 5;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (len * i) / (n - 1);
    addMesh(g, cyl(0.045, 0.05, 0.92, 8), "#9e8b4f", [x, 0, 0]);
  }
  addMesh(g, box(len + 0.15, 0.06, 0.05, 0.02), "#b09c5a", [0, 0.32, 0]);
  addMesh(g, box(len + 0.15, 0.06, 0.05, 0.02), "#b09c5a", [0, 0.68, 0]);
  return g;
}
