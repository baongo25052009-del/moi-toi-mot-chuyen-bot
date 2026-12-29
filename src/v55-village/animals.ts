// Articulated 3D toon village animals, sandal prop & village landmarks for VillageV55
// Built on twoTone shading (shade.ts) so every animal & prop receives crisp sunlight,
// blue-violet shadows, and 3px InkPass outlines while every joint animates smoothly per frame.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { twoTone } from "./shade";
import { strawHD, roofHD, stoneHD, bananaLeafHD } from "./paint";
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

// Shared plum-ink BackSide material matching 2D character outlines (#241726)
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: "#241726", side: THREE.BackSide });

/** Builds a crack-free inverted-hull outline geometry by averaging normals at coincident vertices
 *  and offsetting outward along smooth normals (compensated for non-uniform mesh scale). */
const makeOutlineGeo = (geo: THREE.BufferGeometry, thickness: number, scale?: [number, number, number]): THREE.BufferGeometry => {
  const g = geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const sx = scale ? Math.max(0.25, Math.abs(scale[0])) : 1;
  const sy = scale ? Math.max(0.25, Math.abs(scale[1])) : 1;
  const sz = scale ? Math.max(0.25, Math.abs(scale[2])) : 1;

  // Average normals across coincident positions so box/cylinder/sphere UV seams stay watertight
  const sum = new Map<string, [number, number, number]>();
  const keys: string[] = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    keys[i] = k;
    const prev = sum.get(k);
    const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
    if (prev) { prev[0] += nx; prev[1] += ny; prev[2] += nz; }
    else sum.set(k, [nx, ny, nz]);
  }
  for (let i = 0; i < pos.count; i++) {
    const avg = sum.get(keys[i])!;
    const len = Math.hypot(avg[0], avg[1], avg[2]) || 1;
    const nx = avg[0] / len, ny = avg[1] / len, nz = avg[2] / len;
    pos.setXYZ(
      i,
      pos.getX(i) + (nx * thickness) / sx,
      pos.getY(i) + (ny * thickness) / sy,
      pos.getZ(i) + (nz * thickness) / sz,
    );
  }
  pos.needsUpdate = true;
  return g;
};

const addMesh = (
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  color: string,
  pos: [number, number, number],
  opts?: { rot?: [number, number, number]; scale?: [number, number, number]; noInk?: boolean; map?: THREE.Texture; shadow?: boolean; outline?: number },
) => {
  const m = new THREE.Mesh(geo, toonMat(color, { map: opts?.map }));
  m.position.set(pos[0], pos[1], pos[2]);
  if (opts?.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts?.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  m.castShadow = opts?.shadow !== false;
  m.receiveShadow = true;
  if (opts?.noInk) m.layers.set(NOINK);
  parent.add(m);
  if (opts?.outline && opts.outline > 0) {
    const om = new THREE.Mesh(makeOutlineGeo(geo, opts.outline, opts.scale), OUTLINE_MAT);
    om.position.copy(m.position);
    om.rotation.copy(m.rotation);
    om.scale.copy(m.scale);
    om.castShadow = false;
    om.receiveShadow = false;
    om.layers.set(NOINK);
    parent.add(om);
  }
  return m;
};

const cyl = (rt: number, rb: number, h: number, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0);
const box = (w: number, h: number, d: number, r = 0) =>
  (r > 0 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.45)) : new THREE.BoxGeometry(w, h, d)).translate(0, h / 2, 0);
const sph = (r: number) => new THREE.SphereGeometry(r, 20, 14);
const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0);
const tube = (pts: [number, number, number][], r: number, seg = 16) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 8, false);

/** Smooth watertight curved horn geometry tapering from rBase to a rounded tip (ZERO TubeGeometry outline spikes or blunt cut ends — fixes B2!). */
const taperedHorn = (pts: [number, number, number][], rBase: number, rTip: number, segs = 22, radSegs = 12): THREE.BufferGeometry => {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(segs, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const center = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Graceful organic taper from thick base to narrow rounded tip
    const r = rBase * (1 - u) ** 0.72 + rTip * u;
    for (let j = 0; j < radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = ca * N.x + sa * B.x;
      const ny = ca * N.y + sa * B.y;
      const nz = ca * N.z + sa * B.z;
      positions.push(center.x + nx * r, center.y + ny * r, center.z + nz * r);
      normals.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const jn = (j + 1) % radSegs;
      const a = i * radSegs + j;
      const b = (i + 1) * radSegs + j;
      const c = (i + 1) * radSegs + jn;
      const d = i * radSegs + jn;
      indices.push(a, d, b, b, d, c);
    }
  }
  // Smooth rounded tip apex cap so horn tip is cleanly pointed and closed
  const tipCenter = curve.getPointAt(1);
  const tipTan = frames.tangents[segs].clone().normalize();
  const apexIdx = positions.length / 3;
  positions.push(
    tipCenter.x + tipTan.x * rTip * 1.4,
    tipCenter.y + tipTan.y * rTip * 1.4,
    tipCenter.z + tipTan.z * rTip * 1.4,
  );
  normals.push(tipTan.x, tipTan.y, tipTan.z);
  const lastRing = segs * radSegs;
  for (let j = 0; j < radSegs; j++) {
    const jn = (j + 1) % radSegs;
    indices.push(lastRing + j, lastRing + jn, apexIdx);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
};

// ---------------- 3D Sandal ("Chiếc dép" of ông chủ — unmistakably curved Vietnamese sandal, NOT a yellow plank! Fixes A2) ----------------
export function buildSandal(): THREE.Group {
  const g = new THREE.Group();
  // Rounded dark leather sole with contoured heel & wider toe cap
  addMesh(g, sph(0.11), "#5e361c", [0.06, 0.022, 0], { scale: [1.35, 0.24, 0.78], outline: 0.011 });
  addMesh(g, sph(0.095), "#5e361c", [-0.08, 0.022, 0], { scale: [1.15, 0.24, 0.66], outline: 0.011 });
  // Subtle warm-chestnut footbed lining (muted so it never looks like a bright yellow plank)
  addMesh(g, sph(0.092), "#9c6838", [0.05, 0.040, 0], { scale: [1.28, 0.14, 0.68], noInk: true });
  addMesh(g, sph(0.080), "#9c6838", [-0.075, 0.040, 0], { scale: [1.08, 0.14, 0.56], noInk: true });
  // Distinct curved dark-brown Y-thong / cross strap rising clearly above footbed
  addMesh(g, tube([[0.01, 0.036, -0.074], [0.035, 0.118, 0], [0.01, 0.036, 0.074]], 0.022, 12), "#3a2010", [0, 0, 0], { outline: 0.008 });
  addMesh(g, tube([[0.12, 0.036, 0], [0.035, 0.112, 0]], 0.018, 8), "#3a2010", [0, 0, 0], { outline: 0.007 });
  return g;
}

// ---------------- 1. Articulated Water Buffalo ("Chú trâu đồng" — bold cel outline + crisp 2-tone!) ----------------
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
    addMesh(piv, cyl(0.115, 0.095, 0.68), "#5a6073", [0, -0.66, 0], { outline: 0.018 });
    addMesh(piv, box(0.20, 0.08, 0.20, 0.025), "#262834", [0, -0.72, 0], { outline: 0.014 });
    root.add(piv);
    return piv;
  });

  // Warm-lit slate-blue torso & hump so 2-tone sunlight vs purple cel shade pops clearly!
  addMesh(root, box(1.48, 0.78, 0.82, 0.24), "#6e768b", [0, 0.56, 0], { outline: 0.024 });
  addMesh(root, sph(0.36), "#636b7f", [0.34, 1.18, 0], { scale: [1.18, 0.52, 0.94], outline: 0.020 });

  const head = new THREE.Group();
  head.position.set(0.70, 1.02, 0);
  addMesh(head, box(0.46, 0.46, 0.52, 0.12), "#6e768b", [0.10, -0.22, 0], { rot: [0, 0, -0.22], outline: 0.021 });
  addMesh(head, box(0.48, 0.36, 0.44, 0.10), "#60687d", [0.40, -0.26, 0], { rot: [0, 0, -0.26], outline: 0.020 });
  // Pink-mauve muzzle + clear dark nostrils + unmistakable 3D circular brass nose ring (Torus angled for 3/4 readability — fixes B3!)
  addMesh(head, box(0.22, 0.24, 0.36, 0.07), "#bcaab3", [0.62, -0.32, 0], { outline: 0.016 });
  addMesh(head, sph(0.038), "#141418", [0.725, -0.225, 0.095], { noInk: true });
  addMesh(head, sph(0.038), "#141418", [0.725, -0.225, -0.095], { noInk: true });
  const ringGeo = new THREE.TorusGeometry(0.062, 0.016, 10, 24);
  addMesh(head, ringGeo, "#e8bc48", [0.735, -0.345, 0.0], { rot: [0.15, 0.68, 0.18], outline: 0.007 });
  // Expressive eyes + bold brow ridges
  addMesh(head, sph(0.058), "#ffffff", [0.48, -0.02, 0.218], { noInk: true, outline: 0.009 });
  addMesh(head, sph(0.058), "#ffffff", [0.48, -0.02, -0.218], { noInk: true, outline: 0.009 });
  addMesh(head, sph(0.035), "#141218", [0.52, -0.025, 0.236], { noInk: true });
  addMesh(head, sph(0.035), "#141218", [0.52, -0.025, -0.236], { noInk: true });
  addMesh(head, box(0.15, 0.048, 0.06, 0.015), "#241726", [0.49, 0.05, 0.22], { rot: [0, 0, -0.26], noInk: true });
  addMesh(head, box(0.15, 0.048, 0.06, 0.015), "#241726", [0.49, 0.05, -0.22], { rot: [0, 0, -0.26], noInk: true });
  // Smooth sweeping tapered crescent buffalo horns — zero black spikes, cleanly pointed tips (fixes B2!)
  addMesh(head, taperedHorn([[0.28, 0.10, 0.15], [0.20, 0.28, 0.44], [0.00, 0.45, 0.68], [-0.12, 0.58, 0.56]], 0.064, 0.010), "#3c3742", [0, 0, 0], { outline: 0.013 });
  addMesh(head, taperedHorn([[0.28, 0.10, -0.15], [0.20, 0.28, -0.44], [0.00, 0.45, -0.68], [-0.12, 0.58, -0.56]], 0.064, 0.010), "#3c3742", [0, 0, 0], { outline: 0.013 });
  // Ears cleanly separated BELOW & BACK from the horn roots (fixes B2!)
  addMesh(head, box(0.20, 0.075, 0.24, 0.03), "#646a7a", [0.14, -0.10, 0.29], { rot: [0.46, -0.34, -0.16], outline: 0.014 });
  addMesh(head, box(0.20, 0.075, 0.24, 0.03), "#646a7a", [0.14, -0.10, -0.29], { rot: [-0.46, 0.34, -0.16], outline: 0.014 });
  const nostrilL = new THREE.Object3D(); nostrilL.position.set(0.75, -0.225, 0.095);
  const nostrilR = new THREE.Object3D(); nostrilR.position.set(0.75, -0.225, -0.095);
  head.add(nostrilL, nostrilR);
  root.add(head);

  const tail = new THREE.Group();
  tail.position.set(-0.74, 1.08, 0);
  addMesh(tail, cyl(0.028, 0.032, 0.54), "#3c404c", [0, -0.54, 0], { rot: [0, 0, -0.25], outline: 0.010 });
  addMesh(tail, sph(0.072), "#22242c", [-0.14, -0.56, 0], { outline: 0.012 });
  root.add(tail);

  return { root, head, legs, tail, nostrilL, nostrilR };
}

// ---------------- 2. Articulated Spotted Cow ("Bò đốm") ----------------
export type SimpleAnimalRig = { root: THREE.Group; head: THREE.Group; legs?: THREE.Group[]; tail?: THREE.Group };
export function buildCow(): SimpleAnimalRig {
  const root = new THREE.Group();
  for (const [lx, lz] of [[-0.44, 0.20], [-0.44, -0.20], [0.44, 0.20], [0.44, -0.20]]) {
    addMesh(root, cyl(0.08, 0.068, 0.68), "#f2eadf", [lx, 0.04, lz], { outline: 0.015 });
    addMesh(root, box(0.15, 0.07, 0.15, 0.02), "#3a3130", [lx, 0, lz], { outline: 0.012 });
  }
  addMesh(root, box(1.32, 0.68, 0.68, 0.18), "#f7f1e8", [0, 0.52, 0], { outline: 0.022 });
  addMesh(root, sph(0.24), "#4c372c", [-0.20, 0.88, 0.28], { scale: [1.25, 0.85, 0.42], noInk: true });
  addMesh(root, sph(0.22), "#4c372c", [0.26, 0.92, -0.28], { scale: [1.18, 0.9, 0.42], noInk: true });
  const head = new THREE.Group();
  head.position.set(0.68, 0.96, 0);
  addMesh(head, box(0.40, 0.38, 0.42, 0.09), "#f7f1e8", [0.10, -0.18, 0], { outline: 0.019 });
  addMesh(head, box(0.26, 0.22, 0.34, 0.07), "#f4a8b8", [0.34, -0.22, 0], { outline: 0.015 });
  addMesh(head, cone(0.04, 0.15), "#e6d8be", [0.06, 0.18, 0.14], { rot: [-0.2, 0, 0], outline: 0.010 });
  addMesh(head, cone(0.04, 0.15), "#e6d8be", [0.06, 0.18, -0.14], { rot: [0.2, 0, 0], outline: 0.010 });
  addMesh(head, sph(0.040), "#151418", [0.27, 0.02, 0.18], { noInk: true });
  addMesh(head, sph(0.040), "#151418", [0.27, 0.02, -0.18], { noInk: true });
  root.add(head);
  return { root, head };
}

// ---------------- 3. Articulated Pink Pig ("Chú heo hồng" — welded legs + bold toon outline!) ----------------
export function buildPig(): SimpleAnimalRig {
  const root = new THREE.Group();
  const legPos: [number, number, number][] = [
    [-0.24, 0.46, 0.145], [-0.24, 0.46, -0.145],
    [0.24, 0.46, 0.145],  [0.24, 0.46, -0.145],
  ];
  const legs = legPos.map(([lx, ly, lz]) => {
    const piv = new THREE.Group();
    piv.position.set(lx, ly, lz);
    addMesh(piv, cyl(0.088, 0.064, 0.44), "#ec92a5", [0, -0.42, 0], { outline: 0.014 });
    addMesh(piv, cyl(0.064, 0.068, 0.068), "#683e46", [0, -0.46, 0], { outline: 0.011 });
    root.add(piv);
    return piv;
  });
  addMesh(root, sph(0.35), "#f5a6b6", [0, 0.51, 0], { scale: [1.36, 0.94, 0.96], outline: 0.019 });
  const head = new THREE.Group();
  head.position.set(0.36, 0.58, 0);
  addMesh(head, sph(0.255), "#f5a6b6", [0.04, 0.02, 0], { outline: 0.017 });
  addMesh(head, cyl(0.10, 0.108, 0.12, 14), "#eb7b92", [0.23, -0.02, 0], { rot: [0, 0, -Math.PI / 2], outline: 0.013 });
  addMesh(head, sph(0.025), "#4a1b26", [0.35, -0.015, 0.036], { noInk: true });
  addMesh(head, sph(0.025), "#4a1b26", [0.35, -0.015, -0.036], { noInk: true });
  addMesh(head, sph(0.038), "#151218", [0.255, 0.08, 0.118], { noInk: true });
  addMesh(head, sph(0.038), "#151218", [0.255, 0.08, -0.118], { noInk: true });
  addMesh(head, sph(0.042), "#fb7185", [0.21, 0.01, 0.168], { scale: [0.5, 0.68, 1], noInk: true });
  addMesh(head, sph(0.042), "#fb7185", [0.21, 0.01, -0.168], { scale: [0.5, 0.68, 1], noInk: true });
  addMesh(head, box(0.16, 0.14, 0.05, 0.02), "#ea889b", [0.02, 0.18, 0.19], { rot: [-0.6, 0.3, 0.45], outline: 0.013 });
  addMesh(head, box(0.16, 0.14, 0.05, 0.02), "#ea889b", [0.02, 0.18, -0.19], { rot: [0.6, -0.3, 0.45], outline: 0.013 });
  root.add(head);
  addMesh(root, tube([[-0.43, 0.50, 0], [-0.55, 0.58, 0.05], [-0.52, 0.68, -0.03], [-0.44, 0.62, 0.04]], 0.025), "#e07188", [0, 0, 0], { outline: 0.010 });
  return { root, head, legs };
}

// ---------------- 4. Tabby Cat ("Mèo vàng") ----------------
export function buildCat(): SimpleAnimalRig {
  const root = new THREE.Group();
  for (const lz of [0.075, -0.075]) {
    addMesh(root, cyl(0.048, 0.052, 0.24), "#f7ecd6", [0.11, 0, lz], { outline: 0.011 });
    addMesh(root, sph(0.052), "#fdf6e7", [0.15, 0.03, lz], { scale: [1.3, 0.55, 0.95], outline: 0.010 });
  }
  addMesh(root, sph(0.18), "#e59a4a", [-0.03, 0.19, 0], { scale: [1.05, 1.08, 0.96], outline: 0.015 });
  addMesh(root, sph(0.115), "#fef3c7", [0.10, 0.20, 0], { scale: [0.7, 1.0, 0.85], noInk: true });
  addMesh(root, box(0.06, 0.14, 0.28, 0.02), "#9c511d", [-0.06, 0.14, 0], { noInk: true });

  const head = new THREE.Group();
  head.position.set(0.05, 0.44, 0);
  addMesh(head, sph(0.16), "#e59a4a", [0, 0, 0], { scale: [1, 0.96, 1.06], outline: 0.015 });
  addMesh(head, cone(0.068, 0.145, 4), "#c4712a", [0, 0.10, 0.095], { rot: [-0.28, 0, 0], outline: 0.011 });
  addMesh(head, cone(0.068, 0.145, 4), "#c4712a", [0, 0.10, -0.095], { rot: [0.28, 0, 0], outline: 0.011 });
  addMesh(head, cone(0.038, 0.088, 4), "#f9a8d4", [0.025, 0.11, 0.092], { rot: [-0.28, 0, 0], noInk: true });
  addMesh(head, cone(0.038, 0.088, 4), "#f9a8d4", [0.025, 0.11, -0.092], { rot: [0.28, 0, 0], noInk: true });
  addMesh(head, sph(0.038), "#15803d", [0.135, 0.025, 0.062], { noInk: true, outline: 0.006 });
  addMesh(head, sph(0.038), "#15803d", [0.135, 0.025, -0.062], { noInk: true, outline: 0.006 });
  addMesh(head, sph(0.019), "#0f172a", [0.164, 0.03, 0.062], { noInk: true });
  addMesh(head, sph(0.019), "#0f172a", [0.164, 0.03, -0.062], { noInk: true });
  addMesh(head, sph(0.026), "#f472b6", [0.16, -0.015, 0], { noInk: true });
  for (const s of [-1, 1]) {
    addMesh(head, tube([[0.14, -0.005, s * 0.055], [0.17, 0.01, s * 0.165]], 0.009, 6), "#241726", [0, 0, 0], { noInk: true });
    addMesh(head, tube([[0.14, -0.02, s * 0.055], [0.17, -0.04, s * 0.17]], 0.009, 6), "#241726", [0, 0, 0], { noInk: true });
  }
  root.add(head);
  const tail = new THREE.Group();
  tail.position.set(-0.16, 0.12, 0);
  addMesh(tail, tube([[0, 0, 0], [-0.16, 0.18, 0], [-0.12, 0.44, 0], [-0.04, 0.50, 0]], 0.036), "#a4551d", [0, 0, 0], { outline: 0.011 });
  root.add(tail);
  return { root, head, tail };
}

// ---------------- 5. Village Dog ("Chó con") ----------------
export function buildDog(): SimpleAnimalRig {
  const root = new THREE.Group();
  for (const [lx, lz, col] of [[-0.24, 0.12, "#c97a2f"], [-0.24, -0.12, "#c97a2f"], [0.22, 0.12, "#f5e3c6"], [0.22, -0.12, "#f5e3c6"]] as const) {
    addMesh(root, cyl(0.052, 0.044, 0.40), col, [lx, 0, lz], { outline: 0.012 });
  }
  addMesh(root, box(0.68, 0.34, 0.34, 0.10), "#d98d3c", [0, 0.28, 0], { outline: 0.016 });
  addMesh(root, cyl(0.15, 0.15, 0.06, 12), "#dc2626", [0.28, 0.50, 0], { outline: 0.010 });
  addMesh(root, sph(0.045), "#facc15", [0.35, 0.48, 0], { noInk: true, outline: 0.008 });

  const head = new THREE.Group();
  head.position.set(0.35, 0.68, 0);
  addMesh(head, sph(0.195), "#d98d3c", [0, 0, 0], { outline: 0.016 });
  addMesh(head, box(0.19, 0.13, 0.17, 0.04), "#f8e8ce", [0.15, -0.10, 0], { outline: 0.012 });
  addMesh(head, sph(0.036), "#181418", [0.25, -0.02, 0], { noInk: true });
  addMesh(head, cone(0.068, 0.16, 4), "#c97a2f", [-0.04, 0.12, 0.10], { rot: [-0.2, 0, 0], outline: 0.011 });
  addMesh(head, cone(0.068, 0.16, 4), "#c97a2f", [-0.04, 0.12, -0.10], { rot: [0.2, 0, 0], outline: 0.011 });
  addMesh(head, sph(0.032), "#111216", [0.15, 0.04, 0.088], { noInk: true });
  addMesh(head, sph(0.032), "#111216", [0.15, 0.04, -0.088], { noInk: true });
  root.add(head);

  const tail = new THREE.Group();
  tail.position.set(-0.34, 0.54, 0);
  addMesh(tail, tube([[0, 0, 0], [-0.14, 0.16, 0], [-0.06, 0.30, 0]], 0.04), "#d98d3c", [0, 0, 0], { outline: 0.011 });
  root.add(tail);
  return { root, head, tail };
}

// ---------------- 6. Articulated Rooster ("Gà trống" — bold cel outline + pecks + clamps sandal!) ----------------
export type RoosterRig = { root: THREE.Group; head: THREE.Group; legs: THREE.Group[]; beakSandal: THREE.Group };
export function buildRooster(bodyColor = "#f7f3eb"): RoosterRig {
  const root = new THREE.Group();
  const legs = [0.065, -0.065].map((lz) => {
    const piv = new THREE.Group();
    piv.position.set(-0.02, 0.24, lz);
    addMesh(piv, cyl(0.022, 0.022, 0.25), "#e58922", [0, -0.24, 0], { outline: 0.008 });
    addMesh(piv, box(0.11, 0.028, 0.065, 0.008), "#e58922", [0.03, -0.24, 0], { outline: 0.008 });
    root.add(piv);
    return piv;
  });
  addMesh(root, sph(0.18), bodyColor, [0, 0.33, 0], { scale: [1.25, 0.92, 0.95], outline: 0.015 });
  addMesh(root, box(0.22, 0.07, 0.045, 0.02), "#1f7a3e", [-0.21, 0.38, 0], { rot: [0, 0, -0.65], outline: 0.011 });
  addMesh(root, box(0.24, 0.07, 0.045, 0.02), "#b45309", [-0.23, 0.42, 0.035], { rot: [0, 0, -0.82], outline: 0.011 });
  addMesh(root, box(0.20, 0.06, 0.045, 0.02), "#1e3a5f", [-0.22, 0.36, -0.035], { rot: [0, 0, -0.5], outline: 0.011 });

  const head = new THREE.Group();
  head.position.set(0.14, 0.44, 0);
  addMesh(head, sph(0.105), "#eab349", [0.02, 0.06, 0], { outline: 0.013 });
  addMesh(head, sph(0.048), "#dc2626", [0.03, 0.18, 0], { outline: 0.009 });
  addMesh(head, sph(0.038), "#b91c1c", [-0.02, 0.16, 0], { outline: 0.009 });
  addMesh(head, sph(0.032), "#dc2626", [0.09, -0.02, 0], { outline: 0.008 });
  addMesh(head, cone(0.038, 0.10, 8), "#f59e0b", [0.11, 0.06, 0], { rot: [0, 0, -Math.PI / 2], outline: 0.009 });
  addMesh(head, sph(0.023), "#111216", [0.08, 0.09, 0.075], { noInk: true });
  addMesh(head, sph(0.023), "#111216", [0.08, 0.09, -0.075], { noInk: true });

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
  addMesh(g, sph(0.20), "#faf8f2", [0, 0.14, 0], { scale: [1.35, 0.78, 0.92], outline: 0.014 });
  addMesh(g, sph(0.115), "#faf8f2", [0.22, 0.34, 0], { outline: 0.013 });
  addMesh(g, box(0.14, 0.045, 0.10, 0.02), "#f59e0b", [0.33, 0.30, 0], { outline: 0.009 });
  addMesh(g, sph(0.025), "#141418", [0.29, 0.37, 0.085], { noInk: true });
  addMesh(g, sph(0.025), "#141418", [0.29, 0.37, -0.085], { noInk: true });
  return g;
}

export function buildKoi(col = "#f97316"): THREE.Group {
  const g = new THREE.Group();
  addMesh(g, sph(0.11), col, [0, 0.03, 0], { scale: [2.1, 0.55, 0.85], outline: 0.011 });
  addMesh(g, sph(0.075), "#fff7ed", [0.05, 0.05, 0], { scale: [0.9, 0.4, 0.75], noInk: true });
  addMesh(g, cone(0.09, 0.18, 4), col, [-0.24, 0.03, 0], { rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.3], outline: 0.008 });
  return g;
}

// ---------------- 8. Village Architecture (4 distinct Vietnamese house styles including mái rạ!) & Nature ----------------
export type CottageStyle = "tileRed" | "thatch" | "tileMoss" | "granary";

export function buildCottage(style: CottageStyle = "tileRed"): THREE.Group {
  const g = new THREE.Group();
  if (style === "thatch") {
    // Classic Northern Vietnamese thatched-roof cottage ("nhà tranh mái rạ")
    addMesh(g, box(5.6, 0.34, 4.2, 0.04), "#8f654c", [0, 0, 0]);
    addMesh(g, box(5.1, 2.55, 3.7, 0.05), "#ead8b6", [0, 0.34, 0]);
    for (const px of [-2.45, -0.82, 0.82, 2.45]) {
      addMesh(g, cyl(0.09, 0.10, 2.65, 8), "#6c482a", [px, 0.34, 1.88]);
    }
    // Bamboo lattice door & shuttered warm windows
    addMesh(g, box(1.10, 1.95, 0.14, 0.02), "#7c5230", [0, 0.34, 1.84]);
    for (const wx of [-1.62, 1.62]) {
      addMesh(g, box(0.90, 0.84, 0.14, 0.02), "#5c3b20", [wx, 1.24, 1.84]);
      addMesh(g, box(0.72, 0.66, 0.16, 0.01), "#ffd682", [wx, 1.33, 1.85], { noInk: true });
    }
    // Thick overhanging golden-brown thatched gable roof ("mái rạ dày") + bamboo ridge beam!
    const s = new THREE.Shape([new THREE.Vector2(-2.95, 0), new THREE.Vector2(2.95, 0), new THREE.Vector2(0, 2.15)]);
    const rg = new THREE.ExtrudeGeometry(s, { depth: 6.6, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 2 })
      .rotateY(Math.PI / 2).translate(-3.3, 0, 0);
    addMesh(g, rg, "#c99b44", [0, 2.78, 0], { map: strawHD() });
    // Overhanging shaggy thatch trim skirt & bamboo ridge pole
    addMesh(g, box(6.8, 0.24, 0.18, 0.06), "#b58432", [0, 2.68, 2.86], { map: strawHD() });
    addMesh(g, cyl(0.08, 0.08, 6.9, 8), "#7c5a2c", [-3.45, 4.95, 0], { rot: [0, 0, -Math.PI / 2] });
    return g;
  }

  if (style === "tileMoss") {
    // Weathered village house with ochre limewash wall, green wooden shutters & mossy olive-brown tile roof
    addMesh(g, box(6.2, 0.42, 4.5, 0.04), "#8c5c49", [0, 0, 0]);
    addMesh(g, box(5.7, 3.05, 4.0, 0.05), "#ebd39f", [0, 0.42, 0]);
    for (const px of [-2.75, -0.95, 0.95, 2.75]) {
      addMesh(g, box(0.18, 3.1, 0.18, 0.02), "#5e3d24", [px, 0.42, 2.02]);
    }
    addMesh(g, box(1.22, 2.15, 0.14, 0.02), "#523522", [0, 0.42, 1.98]);
    for (const wx of [-1.85, 1.85]) {
      addMesh(g, box(1.12, 0.98, 0.13, 0.02), "#496e4b", [wx, 1.42, 1.98]);
      addMesh(g, box(0.76, 0.76, 0.16, 0.01), "#ffe09a", [wx, 1.53, 1.99], { noInk: true });
    }
    const s = new THREE.Shape([new THREE.Vector2(-2.8, 0), new THREE.Vector2(2.8, 0), new THREE.Vector2(0, 1.95)]);
    const rg = new THREE.ExtrudeGeometry(s, { depth: 6.7, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-3.35, 0, 0);
    addMesh(g, rg, "#73694a", [0, 3.42, 0], { map: roofHD("#73694a", true) });
    return g;
  }

  if (style === "granary") {
    // Compact elevated harvest rice granary ("chòi lúa / kho thóc") on timber stilts with steep thatch roof!
    for (const [px, pz] of [[-1.5, 1.2], [1.5, 1.2], [-1.5, -1.2], [1.5, -1.2]]) {
      addMesh(g, cyl(0.12, 0.14, 1.15, 8), "#6b4728", [px, 0, pz]);
    }
    addMesh(g, box(3.6, 0.22, 2.9, 0.04), "#8c6138", [0, 1.05, 0]);
    addMesh(g, box(3.2, 2.05, 2.5, 0.05), "#caa26b", [0, 1.25, 0]);
    // Slatted bamboo wall bands
    for (const by of [1.65, 2.15, 2.65]) {
      addMesh(g, box(3.32, 0.10, 2.62, 0.02), "#7a532c", [0, by, 0]);
    }
    addMesh(g, box(0.90, 1.35, 0.14, 0.02), "#5c3b1f", [0, 1.55, 1.24]);
    const s = new THREE.Shape([new THREE.Vector2(-2.25, 0), new THREE.Vector2(2.25, 0), new THREE.Vector2(0, 1.95)]);
    const rg = new THREE.ExtrudeGeometry(s, { depth: 4.5, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2 })
      .rotateY(Math.PI / 2).translate(-2.25, 0, 0);
    addMesh(g, rg, "#be913d", [0, 3.22, 0], { map: strawHD() });
    return g;
  }

  // Default "tileRed": traditional Vietnamese terracotta-tile roof house (calmer warm baked-clay red)
  addMesh(g, box(5.8, 0.36, 4.4, 0.04), "#945746", [0, 0, 0]);
  addMesh(g, box(5.3, 2.75, 3.9, 0.05), "#f2e5cb", [0, 0.36, 0]);
  for (const px of [-2.55, -0.85, 0.85, 2.55]) {
    addMesh(g, box(0.18, 2.8, 0.18, 0.02), "#6e4427", [px, 0.36, 1.98]);
  }
  addMesh(g, box(1.12, 2.05, 0.14, 0.02), "#6b3e24", [0, 0.36, 1.94]);
  for (const wx of [-1.7, 1.7]) {
    addMesh(g, box(0.96, 0.92, 0.14, 0.02), "#5c341d", [wx, 1.25, 1.94]);
    addMesh(g, box(0.78, 0.74, 0.16, 0.01), "#ffd580", [wx, 1.34, 1.95], { noInk: true });
  }
  const s = new THREE.Shape([new THREE.Vector2(-2.7, 0), new THREE.Vector2(2.7, 0), new THREE.Vector2(0, 1.85)]);
  const rg = new THREE.ExtrudeGeometry(s, { depth: 6.4, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-3.2, 0, 0);
  addMesh(g, rg, "#a44738", [0, 3.05, 0], { map: roofHD("#a44738") });
  return g;
}

/** Rustic Vietnamese glazed brown earthenware water jar ("chum sành") for foreground & courtyard corners! */
export function buildClayJar(sc = 1): THREE.Group {
  const g = new THREE.Group();
  // Base foot -> plump belly -> narrowed neck -> rolled rim
  addMesh(g, cyl(0.24, 0.19, 0.18, 16), "#6d4029", [0, 0, 0], { outline: 0.014 });
  addMesh(g, sph(0.32), "#7f4a2f", [0, 0.38, 0], { scale: [1.0, 1.12, 1.0], outline: 0.016 });
  addMesh(g, cyl(0.19, 0.22, 0.16, 16), "#693b25", [0, 0.62, 0], { outline: 0.013 });
  addMesh(g, cyl(0.23, 0.21, 0.07, 16), "#542e1c", [0, 0.75, 0], { outline: 0.013 });
  // Dark interior water opening on top
  addMesh(g, cyl(0.17, 0.17, 0.02, 14), "#2b2126", [0, 0.805, 0], { noInk: true });
  g.scale.setScalar(sc);
  return g;
}

let _bananaMat: THREE.MeshLambertMaterial | null = null;
const getBananaLeafMat = () => {
  if (!_bananaMat) {
    const tex = bananaLeafHD();
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    _bananaMat = twoTone(new THREE.MeshLambertMaterial({
      color: "#ffffff", map: tex, alphaTest: 0.45, side: THREE.DoubleSide,
    }));
  }
  return _bananaMat;
};

/** Graceful hand-painted foreground overhanging banana fronds ("lá chuối tiền cảnh") kissing outer corners softly! */
export function buildFgBananaFrond(side: -1 | 1 = -1): THREE.Group {
  const g = new THREE.Group();
  const mat = getBananaLeafMat();
  const specs: [number, number, number, number, number][] = [
    [1.25, 0.56, 0.12,  0.14, 0.0],
    [1.05, 0.48, -0.18, -0.12, 0.08],
  ];
  for (const [len, h, rz, ry, dz] of specs) {
    const geo = new THREE.PlaneGeometry(len, h);
    geo.translate(len * 0.5, 0, 0);
    const m = new THREE.Mesh(geo, mat);
    m.scale.x = side;
    m.position.set(0, 0, dz);
    m.rotation.set(0.18, side * ry, side * rz);
    m.castShadow = false;
    m.receiveShadow = false;
    m.layers.set(NOINK);
    g.add(m);
  }
  return g;
}

export function buildHaystack(): THREE.Group {
  const g = new THREE.Group();
  const sm = strawHD();
  addMesh(g, cyl(1.06, 1.20, 0.50, 16), "#d4a43a", [0, 0, 0], { map: sm });
  addMesh(g, cyl(1.12, 1.24, 0.44, 16), "#dfb248", [0, 0.44, 0], { map: sm });
  addMesh(g, cyl(0.98, 1.14, 0.46, 16), "#ce9d36", [0, 0.82, 0], { map: sm });
  addMesh(g, cone(1.08, 1.15, 16), "#dbae42", [0, 1.22, 0], { map: sm });
  addMesh(g, cyl(0.06, 0.06, 0.38, 8), "#6e4829", [0, 2.25, 0]);
  return g;
}

export function buildBananaTree(): THREE.Group {
  const g = new THREE.Group();
  addMesh(g, cyl(0.14, 0.21, 1.25, 12), "#5e853c", [0, 0, 0], { outline: 0.015 });
  addMesh(g, cyl(0.10, 0.145, 1.25, 12), "#739e48", [0, 1.18, 0], { outline: 0.014 });
  // 7 lush hand-painted curved banana leaf fronds radiating cleanly from crown!
  const mat = getBananaLeafMat();
  const leafGeo = new THREE.PlaneGeometry(2.05, 0.92);
  leafGeo.translate(1.02, 0.06, 0);
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2 + 0.15;
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.34, 0);
    pivot.rotation.y = yaw;
    const leaf = new THREE.Mesh(leafGeo, mat);
    leaf.rotation.set(0.32 + (i % 2) * 0.22, 0, 0.12 - (i % 3) * 0.10);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    leaf.layers.set(NOINK);
    pivot.add(leaf);
    g.add(pivot);
  }
  // Curved stem firmly attaching golden banana bunch + purple flower bud directly to trunk (ZERO floating!)
  addMesh(g, tube([[0.04, 2.26, 0], [0.22, 2.16, 0.05], [0.26, 1.92, 0.06]], 0.032, 10), "#4b722c", [0, 0, 0], { outline: 0.008 });
  addMesh(g, cyl(0.13, 0.15, 0.42, 10), "#e4c93d", [0.26, 1.54, 0.06], { outline: 0.012 });
  addMesh(g, cone(0.085, 0.24, 10), "#851e42", [0.26, 1.56, 0.06], { rot: [Math.PI, 0, 0], outline: 0.010 });
  return g;
}

export function buildStoneWell(): THREE.Group {
  const g = new THREE.Group();
  const sm = stoneHD();
  addMesh(g, cyl(0.76, 0.82, 0.84, 16), "#8d8278", [0, 0, 0], { map: sm });
  addMesh(g, cyl(0.60, 0.60, 0.85, 16), "#22586b", [0, 0.02, 0], { noInk: true });
  for (const px of [-0.66, 0.66]) addMesh(g, cyl(0.07, 0.07, 1.85, 8), "#603c22", [px, 0.72, 0]);
  const s = new THREE.Shape([new THREE.Vector2(-0.85, 0), new THREE.Vector2(0.85, 0), new THREE.Vector2(0, 0.68)]);
  const rg = new THREE.ExtrudeGeometry(s, { depth: 2.0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-1.0, 0, 0);
  addMesh(g, rg, "#9c4433", [0, 2.48, 0], { map: roofHD("#9c4433") });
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
    addMesh(g, cyl(0.055, 0.075, h, 8), "#5a9042", [sx, 0, sz], { rot: [0, 0, lean] });
    addMesh(g, sph(0.65), "#4c8438", [sx + lean * 2, h - 0.35, sz], { scale: [1.3, 0.7, 1.2] });
  }
  return g;
}

export function buildBambooFence(len = 3.2): THREE.Group {
  const g = new THREE.Group();
  const n = Math.max(4, Math.round(len / 0.62) + 1);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (len * i) / (n - 1);
    const h = 0.86 + ((i % 2) * 0.08);
    addMesh(g, cyl(0.044, 0.052, h, 8), "#9e8549", [x, 0, 0], { outline: 0.008 });
    // Bamboo lashing knot where horizontal rails cross
    addMesh(g, box(0.11, 0.07, 0.10, 0.02), "#5d4322", [x, 0.62, 0], { noInk: true });
  }
  addMesh(g, box(len + 0.18, 0.065, 0.055, 0.02), "#b49b57", [0, 0.28, 0], { outline: 0.008 });
  addMesh(g, box(len + 0.18, 0.065, 0.055, 0.02), "#b49b57", [0, 0.62, 0], { outline: 0.008 });
  return g;
}
