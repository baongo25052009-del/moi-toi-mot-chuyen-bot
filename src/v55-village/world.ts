// VillageV55 3D world + lit flat-character billboard cast + articulated 3D animals
// Built directly on mromidev/claude-animated-shorts (MIT) world.ts & cast.ts architecture.
import * as THREE from "three";
import { LIGHTS, LOOK } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";
import { yardBrickHD, planksHD, grassHD, stoneHD, pondWaterHD, cloudHD, rep } from "./paint";
import {
  Pen, bodyFront, bodySide, TI, ONG_CHU, CU_BA, VILLAGER_1, VILLAGER_2,
  fxContact, fxShadow, fxSnortSteam, fxDustBurst, fxStars, fxRing,
  type Outfit, type FrontOpts, type SideOpts,
} from "./toon";
import {
  buildBuffalo, buildCow, buildPig, buildCat, buildDog, buildRooster,
  buildDuck, buildKoi, buildSandal, buildCottage, buildHaystack, buildBananaTree,
  buildStoneWell, buildLotusCluster, buildBambooCluster, buildBambooFence,
  type BuffaloRig, type SimpleAnimalRig, type RoosterRig,
} from "./animals";
import {
  FPS, SHOTS, camAt, run10X, trip11State, clamp01, smooth, type V3,
} from "./story";
import { NOINK } from "../location3d/ink";

// ---------------- Canvas Pool & Lit Billboard Actors (from claude-animated-shorts cast.ts) ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
type Req = { key: string; w: number; h: number; k: number; ox: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };

const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { cv, tex, w, h };
};

class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void, ox = 0) {
    const r: Req = { key: `${w}x${h}|${ox}|${key}`, w, h, k, ox, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) {
      const l = want.get(r.key);
      if (l) l.push(r); else want.set(r.key, [r]);
    }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, e.w, e.h);
        g.setTransform(r.k, 0, 0, r.k, r.ox * r.k, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

const blank = (() => {
  if (typeof document === "undefined") return new THREE.Texture();
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  return new THREE.CanvasTexture(c);
})();

const SU = 0.00216; // 1000 design units = 2.16 m (claude-animated-shorts exact scale!)
const CHAR_OX = 180; // +180 design units margin on both left & right (960x1000 canvas -> ZERO hand/prop/splat clipping!)
const BODY_GEO = (() => {
  const g = new THREE.PlaneGeometry(960 * SU, 1000 * SU);
  g.translate(0, (975 - 500) * SU, 0);
  return g;
})();
const CARD_GEO = new THREE.PlaneGeometry(1, 1);

class ActorCard {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  dmat: THREE.MeshDepthMaterial;
  r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(BODY_GEO, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920;
    };
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ";
    this.mesh.renderOrder = 1;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind() {
    const t = this.r?.tex;
    if (t) { this.mat.map = t; this.dmat.map = t; }
  }
}

class FxCard {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  soft: THREE.MeshBasicMaterial;
  blob: THREE.MeshBasicMaterial;
  r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD_GEO, this.mat);
    this.mesh.visible = false;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind(isSoft: boolean) {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t;
      this.mesh.material = this.blob;
      this.mesh.renderOrder = 0.5;
    } else {
      this.mat.map = t;
      this.soft.map = t;
      this.mesh.material = isSoft ? this.soft : this.mat;
      this.mesh.renderOrder = isSoft ? 2 : 1.5;
    }
  }
}

// 4-frame deterministic blinks (claude-animated-shorts cast.ts: half / shut / shut / half every 0.5-2.3s)
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const LID = [0.5, 1, 1, 0.5];
const lidAt = (f: number, seed: number) => {
  let s = Math.round(-50 * hh(seed, 9));
  for (let n = 0; s <= f && n < 240; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(18 + 50 * hh(seed * 31 + n, 13));
  }
  return 0;
};

type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; roll?: number; shadow?: boolean; shadowY?: number; shadowScale?: number;
};
type FxPlace = {
  key: string; cw: number; ch: number; draw: (p: Pen) => void;
  x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean;
};

const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) =>
  "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");

// ---------------- Main Village World ----------------
export class VillageWorld {
  root = new THREE.Group();
  private pool = new Pool();
  private actorCards: ActorCard[] = [];
  private fxCards: FxCard[] = [];
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#b8d0ec", 36, 185);
  private clouds: THREE.Mesh[] = [];
  private waterTex: THREE.Texture;

  // Articulated 3D hero animals & sandal prop
  private buffalo: BuffaloRig;
  private cow: SimpleAnimalRig;
  private pig: SimpleAnimalRig;
  private cat: SimpleAnimalRig;
  private dog: SimpleAnimalRig;
  private roosters: RoosterRig[];
  private ducks: THREE.Group[];
  private kois: THREE.Group[];
  private sandal: THREE.Group;

  private sunDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
  private tmpV = new THREE.Vector3();

  constructor() {
    const R = this.root;

    // 1. 5-stop toon sky dome (claude-animated-shorts world.ts)
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() },
      },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), this.skyMat);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.sky.layers.set(NOINK);
    R.add(this.sky);

    // 2. Lights
    this.hemi = new THREE.HemisphereLight("#dcecff", "#968572", 0.7);
    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -28;
    this.sun.shadow.camera.right = 28;
    this.sun.shadow.camera.top = 24;
    this.sun.shadow.camera.bottom = -24;
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 95;
    R.add(this.hemi, this.sun, this.sun.target);

    // 3. Soft painted cartoon clouds across upper sky
    const cMaps = [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud));
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI * 0.85 + (i / 7) * Math.PI * 0.72;
      const dist = 280 + (i % 3) * 45;
      const cm = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: cMaps[i % 4], transparent: true, depthWrite: false, fog: false }),
      );
      const w = 68 + (i % 3) * 18;
      cm.position.set(Math.cos(a) * dist + 6, 48 + (i % 3) * 16, Math.sin(a) * dist - 40);
      cm.scale.set(w, w * 0.5, 1);
      cm.layers.set(NOINK);
      this.clouds.push(cm);
      R.add(cm);
    }

    // 4. Ground plane (warm harvest grass meadow)
    const grassMat = twoTone(new THREE.MeshLambertMaterial({ map: rep(grassHD(), 38, 38) }));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), grassMat);
    ground.position.set(6, -0.04, -12);
    ground.receiveShadow = true;
    ground.layers.set(NOINK);
    R.add(ground);

    // 5. Red-terracotta Vietnamese brick courtyard (x = -10..+10, z = -3.2..+9.0, top y = 0.00!)
    const yardMat = twoTone(new THREE.MeshLambertMaterial({ map: rep(yardBrickHD(), 8.5, 5.2) }));
    const yard = new THREE.Mesh(new THREE.BoxGeometry(20, 0.16, 12.2).translate(0, -0.08, 0), yardMat);
    yard.position.set(0, 0, 2.9);
    yard.receiveShadow = true;
    yard.layers.set(NOINK);
    R.add(yard);

    // 6. Adjoining warm oak wooden pond deck (x = +10..+24, z = -3.2..+7.0, top y = 0.00!)
    const deckMat = twoTone(new THREE.MeshLambertMaterial({ map: rep(planksHD(), 4.5, 3.4) }));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, 10.2).translate(0, -0.08, 0), deckMat);
    deck.position.set(17, 0, 1.9);
    deck.receiveShadow = true;
    deck.layers.set(NOINK);
    R.add(deck);

    // 7. Clean stone curb separating brick/deck from lotus pond (z = -3.35)
    const curbMat = twoTone(new THREE.MeshLambertMaterial({ map: rep(stoneHD(), 12, 0.5) }));
    const curb = new THREE.Mesh(new THREE.BoxGeometry(34.6, 0.22, 0.44).translate(0, 0.02, 0), curbMat);
    curb.position.set(7, -0.08, -3.35);
    curb.receiveShadow = true;
    R.add(curb);

    // 8. Bright sunlit turquoise lotus pond (z = -17.5 .. -3.45, top y = -0.015)
    this.waterTex = rep(pondWaterHD(), 9, 5);
    const pondMat = new THREE.MeshLambertMaterial({ color: "#ffffff", map: this.waterTex });
    const pond = new THREE.Mesh(new THREE.PlaneGeometry(36, 14.5).rotateX(-Math.PI / 2), pondMat);
    pond.position.set(7, -0.015, -10.6);
    pond.receiveShadow = true;
    pond.layers.set(NOINK);
    R.add(pond);

    // 9. LOW gentle horizon hills FAR away (z = -68..-84, max height 5.2m — ZERO dark green wall!)
    const hillCols = ["#91ba7c", "#83af73", "#9cc288"];
    const hillSpecs: [number, number, number, number][] = [
      [-34, -74, 24, 5.2], [4, -80, 28, 5.6], [42, -72, 24, 4.8],
    ];
    for (let i = 0; i < hillSpecs.length; i++) {
      const [hx, hz, hr, hh] = hillSpecs[i];
      const hm = new THREE.Mesh(new THREE.SphereGeometry(hr, 24, 14), twoTone(new THREE.MeshLambertMaterial({ color: hillCols[i] })));
      hm.scale.set(1.6, hh / hr, 0.7);
      hm.position.set(hx, -0.6, hz);
      hm.layers.set(NOINK);
      R.add(hm);
    }

    // 10. Village Cottages, Well, Haystacks, Banana Trees, Bamboo & Lotuses (ZERO overlaps!)
    const placeStatic = (obj: THREE.Object3D, x: number, y: number, z: number, ry = 0, sc = 1) => {
      obj.position.set(x, y, z);
      obj.rotation.y = ry;
      obj.scale.setScalar(sc);
      R.add(obj);
    };
    placeStatic(buildCottage(), -6.8, 0, -19.2, 0.16, 1.06);
    placeStatic(buildCottage(), 4.6, 0, -20.0, -0.06, 1.08);
    placeStatic(buildCottage(), 16.8, 0, -19.0, -0.20, 1.05);

    placeStatic(buildStoneWell(), -2.95, 0, -0.85, 0, 1.05);     // Right behind cat & dog in Shot 05b!
    placeStatic(buildBananaTree(), 5.35, 0, -2.15, 0.25, 1.08);  // Hero banana tree (S04 & S11, clear of S14c roosters!)
    placeStatic(buildHaystack(), 6.85, 0, -2.25, 0, 1.15);       // Hero golden haystack right beside banana tree!
    placeStatic(buildHaystack(), 10.1, 0, -2.1, 0.5, 0.85);      // Set cleanly back so S10 runner is never obscured!
    placeStatic(buildBananaTree(), -9.0, 0, -1.5, -0.4, 1.02);
    placeStatic(buildBananaTree(), 21.8, 0, -1.4, 0.6, 1.05);

    placeStatic(buildBambooCluster(), -11.5, 0, -6.5, 0, 1.15);
    placeStatic(buildBambooCluster(), 11.2, 0, -17.5, 0.4, 1.1);
    placeStatic(buildBambooCluster(), 24.0, 0, -6.0, -0.3, 1.15);

    placeStatic(buildBambooFence(3.6), -7.6, 0, -3.0, 0.08, 1.0);
    placeStatic(buildBambooFence(3.6), 11.4, 0, -3.0, -0.04, 1.0);

    // Multi-petal pink lotus clusters floating on pond surface
    for (const [lx, lz, sc] of [[-2.4, -5.8, 1.15], [3.2, -6.4, 1.2], [12.8, -5.4, 1.25], [16.2, -6.8, 1.32], [19.4, -5.2, 1.18]] as const) {
      placeStatic(buildLotusCluster(), lx, 0.01, lz, lx, sc);
    }

    // 11. Articulated 3D Hero Animals & Detached Sandal
    this.buffalo = buildBuffalo();
    this.cow = buildCow();
    this.pig = buildPig();
    this.cat = buildCat();
    this.dog = buildDog();
    this.roosters = [buildRooster("#faf6ee"), buildRooster("#f4e8d2"), buildRooster("#fdf9f2")];
    this.ducks = [buildDuck(), buildDuck()];
    this.kois = [buildKoi("#f97316"), buildKoi("#ef4444"), buildKoi("#fb923c")];
    this.sandal = buildSandal();

    R.add(
      this.buffalo.root, this.cow.root, this.pig.root, this.cat.root, this.dog.root,
      ...this.roosters.map((r) => r.root),
      ...this.ducks, ...this.kois, this.sandal,
    );
  }

  private getActor(idx: number) {
    while (this.actorCards.length <= idx) this.actorCards.push(new ActorCard(this.root));
    return this.actorCards[idx];
  }
  private getFx(idx: number) {
    while (this.fxCards.length <= idx) this.fxCards.push(new FxCard(this.root));
    return this.fxCards[idx];
  }

  /** Poses the entire 3D village, animals, cast cards, shadows, and camera for shot `id` at frame `f`. */
  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3 {
    const shot = SHOTS[id - 1] ?? SHOTS[0];
    const t = f / FPS;
    const uShot = clamp01((f - shot.a) / Math.max(1, shot.b - shot.a));
    const L = LIGHTS[shot.light];
    const LK = LOOK[shot.light];

    // ---- Camera (from story.ts) ----
    const c = camAt(id, f);
    cam.fov = c.fov;
    cam.position.set(...c.pos);
    cam.up.set(Math.sin(c.roll), Math.cos(c.roll), 0);
    cam.lookAt(...c.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // ---- Sky, Fog & Two-Tone Sun Lighting (claude-animated-shorts world.ts) ----
    this.sky.position.copy(cam.position);
    const su = this.skyMat.uniforms;
    for (let i = 0; i < 5; i++) untone(LK.sky.c[i], su[`c${i}`].value);
    su.e.value.set(...LK.sky.e.slice(1).map((d) => (d * Math.PI) / 180));
    untone(L.fog, this.fog.color);
    this.fog.near = 38;
    this.fog.far = 185;
    scene.fog = this.fog;

    // Gentle sunlit camera-relative directional key
    const fwd = new THREE.Vector3(...c.look).sub(cam.position).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const azR = (58 * Math.PI) / 180, elR = (46 * Math.PI) / 180;
    this.sunDir.copy(fwd).multiplyScalar(Math.cos(azR) * Math.cos(elR))
      .addScaledVector(right, Math.sin(azR) * Math.cos(elR))
      .addScaledVector(new THREE.Vector3(0, 1, 0), Math.sin(elR)).normalize();
    this.sun.target.position.set(c.look[0], 0, c.look[2]);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 38);
    this.sun.shadow.bias = L.bias;
    this.sun.shadow.normalBias = L.normalBias;
    this.sun.intensity = L.sunI;

    TONE.uLitCol.value.set(...L.lit);
    TONE.uShadeCol.value.set(...L.shade);
    TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert;
    TONE.uSideK.value = L.sideK;
    TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...LK.bounce);
    TONE.uSat.value = LK.sat;
    CHAR.uCharTint.value.set(...L.charTint);
    CHAR.uCharShade.value = L.charShade;
    CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad;
    CHAR.uSideTint.value.set(...L.sideTint);

    for (const cm of this.clouds) cm.lookAt(cam.position);
    this.waterTex.offset.set(t * 0.015, Math.sin(t * 0.4) * 0.01);

    // ---- Default Idle Animal & Sandal Placements (reset cleanly every frame!) ----
    const resetAnimals = () => {
      this.buffalo.root.position.set(2.3, 0, -1.55);
      this.buffalo.root.rotation.set(0, -2.15, 0);
      this.buffalo.root.scale.setScalar(1.06);
      this.buffalo.head.rotation.set(0, 0, 0);
      this.buffalo.legs.forEach((l) => l.rotation.set(0, 0, 0));
      this.buffalo.tail.rotation.z = Math.sin(t * 3.5) * 0.22;

      this.cow.root.position.set(-6.5, 0, -1.6);
      this.cow.root.rotation.set(0, 0.55, 0);
      this.cow.head.rotation.set(0, 0, 0);

      this.pig.root.position.set(4.15, 0, 0.25);
      this.pig.root.rotation.set(0, -2.35, 0);
      this.pig.root.scale.setScalar(1.16);
      this.pig.head.rotation.set(0, 0, 0);
      this.pig.legs?.forEach((l) => l.rotation.set(0, 0, 0));

      this.cat.root.position.set(-3.35, 0, 1.35);
      this.cat.root.rotation.set(0, -0.35, 0);
      this.cat.root.scale.setScalar(1.22);
      this.cat.head.rotation.set(0, 0, 0);
      if (this.cat.tail) this.cat.tail.rotation.x = Math.sin(t * 4) * 0.2;

      this.dog.root.position.set(-2.55, 0, 1.38);
      this.dog.root.rotation.set(0, -0.45, 0);
      this.dog.root.scale.setScalar(1.12);
      this.dog.head.rotation.set(0, 0, 0);
      if (this.dog.tail) this.dog.tail.rotation.x = Math.sin(t * 7) * 0.28;

      const rPos: [number, number, number][] = [[-1.7, 0, -1.35], [-0.65, 0, -1.95], [0.35, 0, -1.65]];
      this.roosters.forEach((r, i) => {
        r.root.position.set(...rPos[i]);
        r.root.rotation.set(0, 0.6 + i * 0.4, 0);
        r.root.scale.setScalar(1.18);
        r.head.rotation.set(0, 0, Math.sin(t * 5 + i) * 0.12);
        r.legs.forEach((l) => l.rotation.set(0, 0, 0));
        r.beakSandal.visible = false;
      });

      this.ducks[0].position.set(14.5 + Math.sin(t * 0.5) * 0.4, 0.01, -5.2);
      this.ducks[0].rotation.y = 0.6;
      this.ducks[1].position.set(17.4 - Math.cos(t * 0.5) * 0.4, 0.01, -6.1);
      this.ducks[1].rotation.y = 2.4;

      this.kois[0].position.set(15.2, 0.01, -4.5); this.kois[0].rotation.y = 0.4;
      this.kois[1].position.set(16.6, 0.01, -4.8); this.kois[1].rotation.y = 2.1;
      this.kois[2].position.set(15.9, 0.01, -5.4); this.kois[2].rotation.y = -0.8;

      this.sandal.visible = false;
      this.sandal.position.set(4.80, 0.02, 2.32);
      this.sandal.rotation.set(0, 0.5, 0);
      this.sandal.scale.setScalar(1.15);
    };
    resetAnimals();

    // ---- Build Per-Shot Characters, Animals & FX ----
    const places: Place[] = [];
    const fxs: FxPlace[] = [];
    const lightAngle = (mirror: boolean) => {
      const sx = this.sunDir.dot(right) * (mirror ? -1 : 1);
      return Math.round(Math.atan2(-this.sunDir.y, sx) / (Math.PI / 4)) * (Math.PI / 4);
    };

    const addChar = (
      idStr: string, o: Outfit, x: number, y: number, z: number,
      fo: FrontOpts, opts?: { scale?: number; roll?: number; shadow?: boolean; shadowY?: number; shadowScale?: number },
    ) => {
      const seed = idStr.charCodeAt(0) + idStr.length * 7;
      const blink = lidAt(f, seed);
      const light = lightAngle(false);
      const merged: FrontOpts = { blink, light, seed, ...fo };
      const key = `F|${idStr}|${JSON.stringify(merged)}`;
      places.push({
        key, x, y, z, scale: opts?.scale ?? 1, roll: opts?.roll ?? 0,
        shadow: opts?.shadow !== false, shadowY: opts?.shadowY ?? 0, shadowScale: opts?.shadowScale ?? 1,
        draw: (p) => bodyFront(p, o, merged),
      });
    };

    const addSideChar = (
      idStr: string, o: Outfit, x: number, y: number, z: number, mirror: boolean,
      so: SideOpts, opts?: { scale?: number; roll?: number; shadow?: boolean; shadowY?: number; shadowScale?: number },
    ) => {
      const seed = idStr.charCodeAt(0) + idStr.length * 7;
      const blink = lidAt(f, seed);
      const light = lightAngle(mirror);
      const merged: SideOpts = { blink, light, seed, ...so };
      const key = `S|${idStr}|${mirror ? 1 : 0}|${JSON.stringify(merged)}`;
      places.push({
        key, x, y, z, scale: opts?.scale ?? 1, mirror, roll: opts?.roll ?? 0,
        shadow: opts?.shadow !== false, shadowY: opts?.shadowY ?? 0, shadowScale: opts?.shadowScale ?? 1,
        draw: (p) => bodySide(p, o, merged),
      });
    };

    // Talk mouth oscillation helper (always lively & open on dialogue!)
    const talkWave = (rate = 0.85) => 0.35 + 0.65 * Math.abs(Math.sin(f * rate));

    switch (id) {
      case 1: { // Giữa mùa gặt vàng ươm, ông chủ ruộng keo kiệt lại định quỵt sạch tiền công của cậu bé.
        const shrug = uShot > 0.38;
        addChar("ti", TI, -0.46, 0, 1.8, {
          expr: "stern", gesture: uShot > 0.68 ? "pointRight" : "hips", facing: 1,
          phase: t * 1.4, tilt: Math.sin(t * 2.2) * 1.8, headTilt: Math.sin(t * 3.1) * 3.5,
        });
        addChar("ong", ONG_CHU, 0.54, 0, 1.8, {
          expr: "smug", gesture: shrug ? "shrug" : "crossed", facing: -1,
          tilt: (shrug ? -3.5 : 1.5) + Math.sin(t * 2.6) * 2.2,
          headTilt: (shrug ? -6 : 2) + Math.sin(t * 3.6) * 3.5,
        });
        break;
      }
      case 2: { // Quanh sân gạch đỏ, đàn trâu bò, heo hồng với mấy chú gà trống đều ngoái cổ hóng chuyện.
        // ALL 4 animal groups actively turn heads & bob/wag continuously (zero freeze!)
        const turnK = smooth(uShot * 2.4);
        this.cow.root.position.set(-0.92, 0, -1.55);
        this.cow.root.rotation.y = -0.58;
        this.cow.head.rotation.y = -0.42 * turnK + Math.sin(t * 3.2) * 0.12;
        this.cow.head.rotation.z = Math.sin(t * 2.4) * 0.06;
        this.buffalo.root.position.set(0.95, 0, -1.65);
        this.buffalo.root.rotation.y = -2.25;
        this.buffalo.head.rotation.y = 0.45 * turnK + Math.sin(t * 2.8) * 0.10;
        this.buffalo.head.rotation.z = Math.sin(t * 2.1) * 0.05;
        this.pig.root.position.set(0.58, 0, 0.38);
        this.pig.root.rotation.y = -2.25;
        this.pig.root.scale.setScalar(1.18);
        this.pig.head.rotation.y = 0.42 * turnK + Math.sin(t * 4.5) * 0.14;
        this.pig.head.rotation.z = Math.sin(t * 3.4) * 0.08;
        this.roosters[0].root.position.set(-0.78, 0, 0.52);
        this.roosters[0].root.rotation.y = -0.95;
        this.roosters[0].head.rotation.y = 0.4 * turnK + Math.sin(t * 5.2) * 0.16;
        this.roosters[0].head.rotation.z = Math.sin(t * 6.0) * 0.15;
        this.roosters[1].root.position.set(-0.15, 0, 0.16);
        this.roosters[1].root.rotation.y = -1.75;
        this.roosters[1].head.rotation.y = 0.45 * turnK + Math.cos(t * 4.8) * 0.16;
        this.roosters[1].head.rotation.z = Math.cos(t * 5.5) * 0.15;
        this.roosters[2].root.position.set(1.5, 0, -0.8);
        break;
      }
      case 3: { // "Tiền đâu mà trả? Con trâu già nhà cậu" — CLOSE-UP ông chủ arguing (bent elbow inside frame!)
        addChar("ong", ONG_CHU, 0.78, 0, 1.8, {
          expr: "angry", gesture: "pointLeft", facing: -1, phase: t * 2.2,
          talkOpen: talkWave(0.65), tilt: -2 + Math.sin(t * 4.2) * 2.8, headTilt: -4 + Math.sin(t * 7.2) * 4,
        });
        addChar("ti", TI, -0.55, 0, 1.9, { expr: "suspicious", gesture: "crossed", facing: 1, headTilt: Math.sin(t * 3) * 3 });
        break;
      }
      case 4: { // "đi chậm như rùa, cày xong hết nắng rồi!" — FULL old water buffalo plodding slowly beside golden haystack!
        this.pig.root.position.set(1.2, 0, -0.8);
        const walkX = 4.10 + uShot * 0.85;
        this.buffalo.root.position.set(walkX, 0, -1.15);
        this.buffalo.root.rotation.y = -0.25;
        this.buffalo.head.rotation.z = -0.14 + Math.sin(t * 2.6) * 0.08;
        this.buffalo.head.rotation.y = Math.sin(t * 1.9) * 0.09;
        const ph = t * 2.4;
        this.buffalo.legs[0].rotation.z = Math.sin(ph) * 0.30;
        this.buffalo.legs[1].rotation.z = -Math.sin(ph) * 0.30;
        this.buffalo.legs[2].rotation.z = -Math.sin(ph) * 0.30;
        this.buffalo.legs[3].rotation.z = Math.sin(ph) * 0.30;
        break;
      }
      case 5: { // Cậu bé chỉ mỉm cười hiền, khẽ ra hiệu về phía gốc chuối xanh bên đống rơm.
        // STRICT Req #3: gentle warm smile (gentleSmile) + calm raising hand signal (hips -> gentleSignal) + continuous nod/sway!
        this.pig.root.position.set(-4.5, 0, -0.5);
        this.buffalo.root.position.set(4.15, 0, -1.45);
        this.buffalo.root.rotation.y = -1.75;
        this.buffalo.head.rotation.z = Math.sin(t * 2.6) * 0.08;
        this.buffalo.head.rotation.y = 0.15 * Math.sin(t * 2.0);
        addChar("ti", TI, 3.45, 0, 1.75, {
          expr: "gentleSmile",
          gesture: uShot < 0.22 ? "hips" : "gentleSignal",
          facing: 1,
          phase: t * 1.3,
          tilt: Math.sin(t * 2.4) * 2.0,
          headTilt: 3 + Math.sin(t * 3.2) * 4.2,
        });
        break;
      }
      case 6: { // "Chú trâu đồng liền hừ mũi thật to," — CLOSE-UP buffalo head blasting soft round white steam clouds at shocked ông chủ!
        this.buffalo.root.position.set(0.95, 0, -1.15);
        this.buffalo.root.rotation.y = 0.04;
        const snortK = smooth(clamp01((f - 548) / 14));
        this.buffalo.head.rotation.z = -0.22 * snortK + 0.08 * smooth(clamp01((f - 564) / 16)) + Math.sin(t * 10) * 0.03;
        this.buffalo.head.rotation.y = 0.08;
        const recoil = f >= 554 ? 9 + Math.sin(t * 22) * 2.2 : Math.sin(t * 4) * 1.5;
        addChar("ong", ONG_CHU, 3.16, 0, -1.15, {
          expr: f >= 554 ? "shock" : "suspicious",
          gesture: f >= 554 ? "shockBack" : "hips",
          facing: -1,
          tilt: recoil,
          headTilt: f >= 554 ? -6 + Math.sin(t * 18) * 3 : 0,
        });
        // Soft round cartoon cloud puffs shooting cleanly from nostrils (depthWrite via soft:false -> ZERO background ink bleed!)
        const stT = clamp01((f - 550) / 36);
        if (f >= 550) {
          fxs.push({
            key: `snort|${Math.round(stT * 24)}`, cw: 640, ch: 420,
            draw: (p) => fxSnortSteam(p, stT),
            x: 2.70, y: 0.86, z: -0.92, w: 1.24, h: 0.78, soft: false,
          });
        }
        break;
      }
      case 7: { // "mèo vàng với chó con đứng chắn ngay lối giếng." — LOW MEDIUM-CLOSE ABOVE subtitle y=1340!
        this.cat.root.position.set(-3.08, 0, 1.32);
        this.cat.root.rotation.y = -1.08;
        this.cat.root.scale.setScalar(1.32);
        this.cat.head.rotation.z = Math.sin(t * 5) * 0.09;
        this.dog.root.position.set(-2.48, 0, 1.38);
        this.dog.root.rotation.y = -1.12;
        this.dog.root.scale.setScalar(1.16);
        this.dog.head.rotation.z = Math.cos(t * 6) * 0.10;
        const skidX = -1.48 - 0.24 * smooth(clamp01(uShot * 2.2));
        addChar("ong", ONG_CHU, skidX, 0, 1.44, {
          mode: "brake", expr: "shock", gesture: "shockBack", facing: -1,
          tilt: Math.sin(t * 16) * 2.2, headTilt: -4 + Math.sin(t * 14) * 3.5,
        });
        break;
      }
      case 8: { // "Ái chà, ông định xù nợ giữa ban ngày à? Cậu bé cày từ sáng sớm đấy!" — bà cụ scolding ông chủ
        addChar("cuba", CU_BA, -0.48, 0, 1.8, {
          expr: "stern", gesture: "pointRight", facing: 1, phase: t * 2.0,
          talkOpen: talkWave(0.55), tilt: 2 + Math.sin(t * 3.4) * 2.2, headTilt: 3 + Math.sin(t * 6.4) * 3.8,
        });
        addChar("ong", ONG_CHU, 0.56, 0, 1.85, {
          expr: "nervous", gesture: uShot > 0.5 ? "shrug" : "crossed", facing: -1,
          look: Math.sin(t * 3.5) * 0.85, tilt: 4.5 + Math.sin(t * 14) * 1.8, headTilt: -3 + Math.sin(t * 5) * 2.5,
        });
        break;
      }
      case 9: { // "Giấy tờ đâu mà đòi? Không có dấu đỏ thì đừng hòng lấy một xu của tôi!" — OTS close-up on wooden pond deck
        addChar("cuba", CU_BA, 15.05, 0, 2.35, { expr: "suspicious", gesture: "hips", facing: 1, headTilt: Math.sin(t * 3) * 3 });
        addChar("ong", ONG_CHU, 16.45, 0, 1.55, {
          expr: "smug", gesture: "pointLeft", facing: -1, phase: t * 2.2,
          talkOpen: talkWave(0.68), tilt: -2.5 + Math.sin(t * 3.8) * 2.5, headTilt: -5 + Math.sin(t * 6.8) * 4,
        });
        break;
      }
      case 10: { // "Đứng bên ao sen nở rộ, bà cụ thong thả rút quyển sổ hợp đồng dấu đỏ ra."
        const revealed = uShot > 0.28;
        addChar("cuba", CU_BA, 15.62, 0, 1.6, {
          expr: revealed ? "wink" : "smile",
          gesture: revealed ? "handOverRight" : "hips",
          prop: revealed ? "contract" : null,
          facing: 1,
          tilt: Math.sin(t * 2.6) * 2.2,
          headTilt: (revealed ? 4 : -2) + Math.sin(t * 3.8) * 3.5,
        });
        addChar("ong", ONG_CHU, 16.65, 0, 1.65, {
          expr: revealed ? "shock" : "smug",
          gesture: revealed ? "shockBack" : "crossed",
          facing: -1,
          tilt: revealed ? 8 + Math.sin(t * 18) * 2.0 : Math.sin(t * 2.5) * 2.0,
          headTilt: revealed ? -5 + Math.sin(t * 15) * 3 : Math.sin(t * 3) * 2.5,
        });
        break;
      }
      case 11: { // "Dưới mặt ao trong vắt, đàn vịt và cá chép bơi tụ lại chờ xem màn lật kèo."
        const g = smooth(uShot);
        this.ducks[0].position.set(14.3 + 1.15 * g, 0.02 + Math.sin(t * 5) * 0.025, -5.8 + 1.15 * g);
        this.ducks[0].rotation.y = -0.7 + Math.sin(t * 3) * 0.12;
        this.ducks[1].position.set(17.9 - 1.15 * g, 0.02 + Math.cos(t * 5) * 0.025, -6.0 + 1.3 * g);
        this.ducks[1].rotation.y = -2.4 + Math.cos(t * 3) * 0.12;
        this.kois[0].position.set(15.0 + 0.65 * g, 0.02, -5.0 + 0.9 * g); this.kois[0].rotation.y = -0.8 + Math.sin(t * 7) * 0.2;
        this.kois[1].position.set(16.1 + Math.sin(t * 4) * 0.1, 0.02, -5.8 + 1.45 * g); this.kois[1].rotation.y = -1.55 + Math.sin(t * 8) * 0.22;
        this.kois[2].position.set(17.2 - 0.65 * g, 0.02, -4.9 + 0.85 * g); this.kois[2].rotation.y = -2.3 + Math.cos(t * 7) * 0.2;
        for (const [rx, rz, off] of [[15.45, -4.65, 0], [16.75, -4.70, 0.45]] as const) {
          const rt = (t * 0.75 + off) % 1;
          fxs.push({ key: `ring|${Math.round(rt * 20)}`, cw: 600, ch: 600, draw: (p) => fxRing(p, rt), x: rx, y: 0.015, z: rz, w: 1.5, h: 1.5, flat: true, soft: true });
        }
        break;
      }
      case 12: { // "Thấy hết đường chối, ông chủ hốt hoảng cắm cổ chạy biến dọc bờ ao trốn nợ!"
        const rx = run10X(f);
        addSideChar("ong", ONG_CHU, rx, 0, 1.85, true, {
          mode: "run", expr: "shock", phase: t * 2.6, stride: 1.08,
        });
        addChar("ti", TI, 15.85, 0, 1.95, { expr: "laugh", gesture: "pointLeft", facing: -1, phase: t * 2.2, headTilt: Math.sin(t * 6) * 4 });
        addChar("cuba", CU_BA, 16.65, 0, 1.85, { expr: "smile", prop: "contract", facing: -1, tilt: Math.sin(t * 3) * 2 });
        break;
      }
      case 13: { // "Vừa rẽ qua bụi chuối xanh, lão lại vấp phải chú heo hồng rồi ngã lăn kềnh."
        const st = trip11State(f);
        const px = st.phase === "splat" ? 5.65 : st.pigX;
        const pz = st.phase === "splat" ? 1.38 : st.pigZ;
        const pyaw = st.phase === "splat" ? -2.35 : st.pigYaw;
        this.pig.root.position.set(px, 0, pz);
        this.pig.root.rotation.y = pyaw;
        this.pig.root.scale.setScalar(1.20);
        this.pig.head.rotation.z = st.phase === "splat" ? Math.sin(t * 8) * 0.14 : Math.sin(t * 10) * 0.08;
        const trot = st.phase === "run" ? t * 14 : st.phase === "tumble" ? t * 18 : 0;
        if (this.pig.legs) {
          this.pig.legs[0].rotation.z = Math.sin(trot) * 0.45;
          this.pig.legs[1].rotation.z = -Math.sin(trot) * 0.45;
          this.pig.legs[2].rotation.z = -Math.sin(trot) * 0.45;
          this.pig.legs[3].rotation.z = Math.sin(trot) * 0.45;
        }
        this.sandal.visible = st.sandalVisible;
        this.sandal.position.set(...(st.phase === "splat" ? [5.15, 0.02, 2.30] as V3 : st.sandalPos));
        this.sandal.rotation.set(0, 0.55, st.sandalRotZ);
        this.sandal.scale.setScalar(1.22);

        const bare = st.phase !== "run";
        if (st.phase === "splat") {
          const shiver = Math.sin(t * 20) * 2.2;
          addChar("ong", ONG_CHU, st.x + 0.62, st.y, 1.9, {
            mode: "splat", expr: "dazed", barefootLeft: true, headTilt: 8 + shiver,
          }, { shadowY: 0, shadowScale: 1.55 });
          // Big dramatic warm billowing dust burst peaking 5-14 frames AFTER brick impact (soft:false -> ZERO background ink bleed!)
          if (st.dustT >= 0 && st.dustT < 1) {
            fxs.push({
              key: `dust|${Math.round(st.dustT * 28)}`, cw: 760, ch: 460,
              draw: (p) => fxDustBurst(p, st.dustT),
              x: st.x + 0.55, y: 0.52, z: 1.76, w: 2.85, h: 1.72, soft: false,
            });
          }
          const stRot = (t * 1.6) % 1;
          fxs.push({
            key: `stars|${Math.round(stRot * 24)}`, cw: 420, ch: 210,
            draw: (p) => fxStars(p, stRot),
            x: st.x + 0.12, y: 0.62, z: 2.02, w: 0.88, h: 0.44,
          });
        } else {
          addSideChar("ong", ONG_CHU, st.x, st.y, 1.9, true, {
            mode: st.phase,
            expr: "shock",
            phase: t * 2.8,
            stride: 1.1,
            barefootLeft: bare,
            tiltExtra: st.phase === "tumble" ? (st.u - 0.41) * 260 : 0,
          }, { shadowY: 0, shadowScale: Math.max(0.75, 1.0 - st.y * 0.35) });
        }
        break;
      }
      case 14: { // Shot 12a: Bà cụ hands red-stamped "HỢP ĐỒNG" ledger directly to cậu bé (Req #7 continuity!)
        const handed = uShot > 0.52;
        this.pig.root.position.set(5.6, 0, -0.5);
        this.sandal.visible = true;
        this.sandal.position.set(4.56, 0.02, 2.42);
        addChar("cuba", CU_BA, 2.58, 0, 1.94, {
          expr: "smile", gesture: "handOverRight", prop: handed ? null : "contract", facing: 1,
          tilt: 2 * Math.sin(uShot * Math.PI), headTilt: 3 * Math.sin(t * 4),
        });
        addChar("ti", TI, 3.68, 0, 1.9, {
          expr: "gentleSmile", gesture: "receiveLeft", prop: handed ? "contract" : null, facing: -1,
          tilt: -2 * Math.sin(uShot * Math.PI), headTilt: -2 + Math.sin(t * 4.5) * 3,
        });
        addChar("ong", ONG_CHU, 4.62, 0, 1.95, {
          mode: "sitDazed", expr: "dazed", barefootLeft: true, facing: -1,
          tilt: Math.sin(t * 8) * 3.2, headTilt: Math.sin(t * 9) * 5,
        });
        break;
      }
      case 15: { // Shot 12b: Cậu bé holds unclipped "HỢP ĐỒNG" talking calmly; crying ông chủ sits trembling rubbing bump
        this.pig.root.position.set(5.7, 0, -0.55);
        this.sandal.visible = true;
        this.sandal.position.set(4.35, 0.02, 2.42);
        addChar("ti", TI, 3.36, 0, 1.9, {
          expr: "smile", gesture: "handOverRight", prop: "contract", facing: 1,
          talkOpen: talkWave(0.62), tilt: Math.sin(t * 3.2) * 2.2, headTilt: 2 + Math.sin(t * 5) * 3.5,
        });
        addChar("ong", ONG_CHU, 4.38, 0, 1.9, {
          mode: "sitDazed", expr: "cry", barefootLeft: true, facing: -1,
          tilt: Math.sin(t * 16) * 2.4, headTilt: -4 + Math.sin(t * 12) * 3.5,
        });
        break;
      }
      case 16: { // Shot 13a: "Bị cả làng nhìn chằm chằm," — spaced so FULL buffalo head is 100% uncovered (Req #4!)
        this.buffalo.root.position.set(-0.08, 0, -0.55); // square inside open gap between bác nón lá (-0.64) & bà cụ (+0.44)!
        this.buffalo.root.rotation.y = -1.55;
        this.buffalo.root.scale.setScalar(1.08);
        this.buffalo.head.rotation.z = Math.sin(t * 3.5) * 0.06;
        this.pig.root.position.set(0.88, 0, -0.25); // peeking cleanly between bà cụ (+0.44) & cô áo bà ba (+1.28)!
        this.pig.root.rotation.y = -1.62;
        this.pig.head.rotation.z = Math.cos(t * 4.5) * 0.08;
        this.roosters[0].root.position.set(-0.08, 0, 2.15);
        this.roosters[0].root.rotation.y = -1.55;
        this.roosters[0].head.rotation.z = Math.sin(t * 6) * 0.12;

        const lean = smooth(uShot) * 2.5;
        addChar("v1", VILLAGER_1, -0.64, 0, 1.54, { expr: "stern", gesture: "crossed", facing: 0, blink: 0, tilt: lean, headTilt: Math.sin(t * 3.2) * 2.5 });
        addChar("cuba", CU_BA, 0.44, 0, 1.46, { expr: "stern", gesture: "hips", facing: 0, blink: 0, tilt: Math.sin(t * 2.8) * 1.8, headTilt: Math.cos(t * 3.4) * 2.5 });
        addChar("v2", VILLAGER_2, 1.28, 0, 1.54, { expr: "stern", gesture: "crossed", facing: 0, blink: 0, tilt: -lean, headTilt: Math.sin(t * 3.6) * 2.5 });
        break;
      }
      case 17: { // Shot 13b: "lão run rẩy rút nguyên xấp tiền trả đủ gấp đôi."
        this.pig.root.position.set(5.6, 0, -0.6);
        this.sandal.visible = true;
        this.sandal.position.set(4.32, 0.02, 2.42);
        addChar("ti", TI, 3.16, 0, 1.9, { expr: "grin", gesture: "receiveRight", facing: 1, tilt: 2 + Math.sin(t * 3.5) * 2, headTilt: Math.sin(t * 4.2) * 3 });
        addChar("ong", ONG_CHU, 4.18, 0, 1.9, {
          expr: "cry", gesture: "handOverLeft", prop: "cash", barefootLeft: true, facing: -1,
          tilt: -4 + Math.sin(t * 28) * 2.4, headTilt: -3 + Math.sin(t * 22) * 3,
        });
        break;
      }
      case 18: { // Shot 14a: "Cậu bé cười tít mắt," — holds cash cleanly to side (ZERO face overlap!), bà cụ claps!
        addChar("ti", TI, 2.26, 0, 1.9, {
          expr: "laugh", gesture: "cheerSide", prop: "cash", facing: 1,
          tilt: Math.sin(t * 6.5) * 3.5, headTilt: Math.sin(t * 7.5) * 5,
        });
        addChar("cuba", CU_BA, 3.22, 0, 1.85, {
          expr: "smile_closed", gesture: "clap", phase: t * 2.8, facing: -1,
          tilt: Math.sin(t * 4.5) * 2.2, headTilt: Math.cos(t * 5.2) * 3.5,
        });
        break;
      }
      case 19: { // Shot 14b: "còn lão chủ mếu máo mất luôn chiếc dép" — LOW CLOSE-UP: 3 roosters grab sandal & run off ABOVE subtitle!
        const grabU = clamp01((uShot - 0.25) / 0.75);
        const runX = 4.9 + 1.55 * grabU;
        const peckPitch = uShot < 0.25 ? 0.55 * Math.sin((uShot / 0.25) * Math.PI) : -0.08 + Math.sin(t * 20) * 0.08;
        this.sandal.visible = uShot < 0.25;
        this.sandal.position.set(4.95, 0.02, 2.25);
        this.sandal.scale.setScalar(1.32);

        this.roosters[0].root.position.set(runX, 0, 2.22);
        this.roosters[0].root.rotation.y = 0.06;
        this.roosters[0].root.scale.setScalar(1.32);
        this.roosters[0].head.rotation.z = -peckPitch;
        this.roosters[0].beakSandal.visible = uShot >= 0.25;
        this.roosters[1].root.position.set(runX - 0.58, 0, 2.02);
        this.roosters[1].root.rotation.y = 0.12;
        this.roosters[1].root.scale.setScalar(1.20);
        this.roosters[2].root.position.set(runX - 0.50, 0, 2.48);
        this.roosters[2].root.rotation.y = -0.1;
        this.roosters[2].root.scale.setScalar(1.18);
        for (let i = 0; i < 3; i++) {
          const r = this.roosters[i];
          const ph = t * 18 + i * 1.4;
          r.legs[0].rotation.z = Math.sin(ph) * 0.55;
          r.legs[1].rotation.z = -Math.sin(ph) * 0.55;
        }
        break;
      }
      case 20: { // Shot 14c: "cho đàn gà trống!" — 2.46s PUNCHLINE HOLD: ông chủ hopping on 1 foot crying; roosters placed cleanly ABOVE subtitle (Req #5!)
        this.pig.root.position.set(2.9, 0, -0.5);
        const fleeX = 5.10 + uShot * 0.65;
        // Placed at z = 0.25 / -0.08 on the brick yard so BOTH roosters + ALL feet sit completely ABOVE y=1340 subtitle!
        this.roosters[0].root.position.set(fleeX, 0, 0.25);
        this.roosters[0].root.rotation.y = 0.08;
        this.roosters[0].root.scale.setScalar(1.34);
        this.roosters[0].beakSandal.visible = true;
        this.roosters[1].root.position.set(fleeX - 0.58, 0, -0.08);
        this.roosters[1].root.rotation.y = 0.14;
        this.roosters[1].root.scale.setScalar(1.18);
        for (let i = 0; i < 2; i++) {
          const ph = t * 20 + i * 1.3;
          this.roosters[i].legs[0].rotation.z = Math.sin(ph) * 0.58;
          this.roosters[i].legs[1].rotation.z = -Math.sin(ph) * 0.58;
        }
        addChar("ong", ONG_CHU, 4.44, 0, 1.85, {
          mode: "hopOneFoot", expr: "cry", gesture: "reachRight", phase: t * 2.8, barefootLeft: true, facing: 1,
          headTilt: -4 + Math.sin(t * 10) * 4,
        });
        break;
      }
    }

    // ---- Ground Multiply Contact Shadows under EVERY character card (so nobody EVER floats!) ----
    const hl = Math.hypot(this.sunDir.x, this.sunDir.z) || 1;
    const ox = -this.sunDir.x / hl, oz = -this.sunDir.z / hl;
    const sRot = Math.atan2(-ox, -oz);
    const contactHex = hexOf([0.22, 0.22, 0.34], 0.92);
    const tailHex = hexOf([0.44, 0.45, 0.62], 0.72);
    for (const pl of places) {
      if (!pl.shadow) continue;
      const sc = (pl.shadowScale ?? 1) * (pl.scale ?? 1);
      const sy = pl.shadowY ?? 0;
      fxs.push({
        key: `blob|shadow|${tailHex}`, cw: 128, ch: 256,
        draw: (p) => fxShadow(p, tailHex),
        x: pl.x + ox * 0.52 * sc, y: sy + 0.014, z: pl.z + oz * 0.52 * sc,
        w: 0.72 * sc, h: 1.75 * sc, flat: true, rot: sRot,
      });
      fxs.push({
        key: `blob|contact|${contactHex}`, cw: 128, ch: 128,
        draw: (p) => fxContact(p, contactHex),
        x: pl.x + ox * 0.03 * sc, y: sy + 0.018, z: pl.z + oz * 0.03 * sc,
        w: 0.84 * sc, h: 0.46 * sc, flat: true, rot: sRot,
      });
    }

    // ---- Request Canvases (960x1000 w/ CHAR_OX=180!), Flush Pool & Bind Actor/FX Meshes ----
    for (let i = 0; i < places.length; i++) {
      const pl = places[i];
      const ac = this.getActor(i);
      const d = cam.position.distanceTo(this.tmpV.set(pl.x, pl.y + 1.0, pl.z)) / (pl.scale ?? 1);
      const k = d < 3.8 ? 1.8 : d < 7.2 ? 1.4 : 0.9;
      ac.r = this.pool.req(pl.key, Math.round(960 * k), Math.round(1000 * k), k, pl.draw, CHAR_OX);
      ac.mesh.position.set(pl.x, pl.y, pl.z);
      const yaw = Math.atan2(cam.position.x - pl.x, cam.position.z - pl.z);
      ac.mesh.rotation.set(0, yaw, pl.roll ?? 0);
      const sc = pl.scale ?? 1;
      ac.mesh.scale.set(pl.mirror ? -sc : sc, sc, 1);
      ac.mesh.visible = true;
    }
    for (let i = places.length; i < this.actorCards.length; i++) this.actorCards[i].mesh.visible = false;

    for (let i = 0; i < fxs.length; i++) {
      const fx = fxs[i];
      const fc = this.getFx(i);
      fc.r = this.pool.req(fx.key, fx.cw, fx.ch, 1, fx.draw);
      fc.mesh.position.set(fx.x, fx.y, fx.z);
      fc.mesh.scale.set(fx.w, fx.h, 1);
      if (fx.flat) {
        fc.mesh.rotation.set(-Math.PI / 2, 0, fx.rot ?? 0);
      } else {
        fc.mesh.lookAt(cam.position);
        if (fx.rot) fc.mesh.rotateZ(fx.rot);
      }
      fc.mesh.visible = true;
    }
    for (let i = fxs.length; i < this.fxCards.length; i++) this.fxCards[i].mesh.visible = false;

    this.pool.flush();
    for (let i = 0; i < places.length; i++) this.actorCards[i].bind();
    for (let i = 0; i < fxs.length; i++) this.fxCards[i].bind(Boolean(fxs[i].soft));

    return new THREE.Vector3(...c.look);
  }
}
