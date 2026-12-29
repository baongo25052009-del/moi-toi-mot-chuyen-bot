// VillageV55 3D world + lit flat-character billboard cast + articulated 3D animals
// Built directly on mromidev/claude-animated-shorts (MIT) world.ts & cast.ts architecture.
import * as THREE from "three";
import { LIGHTS, LOOK } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";
import { yardBrickHD, planksHD, grassHD, stoneHD, pondWaterHD, riceFieldHD, riceWallHD, cloudHD, rep } from "./paint";
import {
  Pen, bodyFront, bodySide, TI, ONG_CHU, CU_BA, VILLAGER_1, VILLAGER_2,
  fxContact, fxShadow, fxSnortSteam, fxDustBurst, fxStars, fxRing,
  type Outfit, type FrontOpts, type SideOpts,
} from "./toon";
import {
  buildBuffalo, buildCow, buildPig, buildCat, buildDog, buildRooster,
  buildDuck, buildKoi, buildSandal, buildCottage, buildHaystack, buildBananaTree,
  buildStoneWell, buildLotusCluster, buildBambooCluster, buildBambooFence,
  buildClayJar, buildFgBananaFrond,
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
  scale?: number; mirror?: boolean; roll?: number; shadow?: boolean; shadowY?: number; shadowScale?: number; wideShadow?: boolean;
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
  private fog = new THREE.Fog("#f2d6b0", 30, 168);
  private clouds: THREE.Mesh[] = [];
  private waterTex: THREE.Texture;
  private riceRows: { mesh: THREE.Mesh; baseX: number; phase: number }[] = [];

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

    // 1. 5-stop toon sky dome (warm late-afternoon #FFD9A0 horizon -> #7FA9D6 upper sky!)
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
    this.hemi = new THREE.HemisphereLight("#f3dec4", "#8f6f76", 0.55);
    this.sun = new THREE.DirectionalLight("#ffdfa8", 2.9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -28;
    this.sun.shadow.camera.right = 28;
    this.sun.shadow.camera.top = 24;
    this.sun.shadow.camera.bottom = -24;
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 95;
    R.add(this.hemi, this.sun, this.sun.target);

    // 3. Soft warm afternoon cartoon clouds across upper sky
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

    // 4. Outer ground meadow (warm sage-olive grass beyond paddy & village)
    const grassMat = twoTone(new THREE.MeshLambertMaterial({ color: "#e5dbb8", map: rep(grassHD(), 38, 38) }));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), grassMat);
    ground.position.set(6, -0.05, -14);
    ground.receiveShadow = true;
    ground.layers.set(NOINK);
    R.add(ground);

    // 5. Calm muted warm terracotta brick courtyard (#B07A5A, LARGE pavers, low contrast — Req #2!)
    const yardMat = twoTone(new THREE.MeshLambertMaterial({ map: rep(yardBrickHD(), 4.2, 2.6) }));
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

    // 7. Clean stone curb separating brick/deck from rice field & lotus pond (z = -3.35)
    const curbMat = twoTone(new THREE.MeshLambertMaterial({ map: rep(stoneHD(), 12, 0.5) }));
    const curb = new THREE.Mesh(new THREE.BoxGeometry(34.6, 0.22, 0.44).translate(0, 0.02, 0), curbMat);
    curb.position.set(7, -0.08, -3.35);
    curb.receiveShadow = true;
    R.add(curb);

    // 8A. GOLDEN RIPE RICE PADDY ("ruộng lúa chín vàng" — Req #1!) immediately behind the brick courtyard (x = -36 .. +10.0)
    const riceGroundMat = twoTone(new THREE.MeshLambertMaterial({ map: rep(riceFieldHD(), 16, 8) }));
    const riceGround = new THREE.Mesh(new THREE.PlaneGeometry(46, 20).rotateX(-Math.PI / 2), riceGroundMat);
    riceGround.position.set(-13, -0.015, -13.4);
    riceGround.receiveShadow = true;
    riceGround.layers.set(NOINK);
    R.add(riceGround);

    // 6 staggered 3D rows of lush swaying golden rice stalks rising cleanly right behind the brick curb!
    const riceRowSpecs: [number, number, number, string][] = [
      [-3.68, 1.12, 16, "#f7e7b8"],
      [-4.45, 1.20, 15, "#f0da9a"],
      [-5.50, 1.26, 14, "#ebd18a"],
      [-6.85, 1.32, 14, "#e2c478"],
      [-8.55, 1.38, 13, "#d8b86a"],
      [-10.65, 1.44, 13, "#d0ae60"],
    ];
    riceRowSpecs.forEach(([rz, rh, rxRep, tint], idx) => {
      const rTex = rep(riceWallHD(), rxRep, 1);
      rTex.wrapT = THREE.ClampToEdgeWrapping;
      rTex.offset.x = idx * 0.19;
      const rMat = twoTone(new THREE.MeshLambertMaterial({
        color: tint, map: rTex, alphaTest: 0.45, side: THREE.DoubleSide,
      }));
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(36, rh), rMat);
      const baseX = -7.8 + (idx % 2) * 0.35;
      rMesh.position.set(baseX, rh * 0.5 - 0.04, rz);
      rMesh.receiveShadow = true;
      rMesh.layers.set(NOINK);
      R.add(rMesh);
      this.riceRows.push({ mesh: rMesh, baseX, phase: idx * 1.1 });
    });

    // Low earthen bund ("bờ ruộng") cleanly dividing golden rice paddy (x < 10.1) from lotus pond (x > 10.2)
    const bundMat = twoTone(new THREE.MeshLambertMaterial({ color: "#9c8256", map: rep(stoneHD(), 1, 5) }));
    const bund = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 16.0).translate(0, 0.02, 0), bundMat);
    bund.position.set(10.15, -0.06, -11.2);
    bund.receiveShadow = true;
    R.add(bund);

    // 8B. Sunlit turquoise lotus pond — STRICTLY ONLY in the pond zone (x = +10.2 .. +38, z = -18.5 .. -3.35 — Req #1!)
    this.waterTex = rep(pondWaterHD(), 7, 5);
    const pondMat = new THREE.MeshLambertMaterial({ color: "#ffffff", map: this.waterTex });
    const pond = new THREE.Mesh(new THREE.PlaneGeometry(28, 15.2).rotateX(-Math.PI / 2), pondMat);
    pond.position.set(24.2, -0.015, -10.9);
    pond.receiveShadow = true;
    pond.layers.set(NOINK);
    R.add(pond);

    // 9. Misty layered distant mountains ("núi xa mờ" — Req #4! Soft atmospheric peaks rising into warm afternoon haze!)
    const nearMountainSpecs: [number, number, number, number, string][] = [
      [-42, -74, 28, 9.5, "#93a88a"],
      [-4,  -78, 32, 10.5, "#8da386"],
      [34,  -74, 30, 9.2, "#95aa8d"],
    ];
    for (const [mx, mz, mr, mh, col] of nearMountainSpecs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(mr, 24, 14), twoTone(new THREE.MeshLambertMaterial({ color: col })));
      m.scale.set(1.65, mh / mr, 0.65);
      m.position.set(mx, -0.8, mz);
      m.layers.set(NOINK);
      R.add(m);
    }
    const farPeakSpecs: [number, number, number, number, string][] = [
      [-56, -112, 34, 18.0, "#7f98b8"],
      [-14, -120, 42, 23.5, "#7892b5"],
      [18,  -116, 36, 19.5, "#839cbb"],
      [56,  -112, 34, 17.0, "#819ab9"],
    ];
    for (const [mx, mz, mr, mh, col] of farPeakSpecs) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(mr, 28, 16),
        new THREE.MeshBasicMaterial({ color: col, fog: true }),
      );
      m.scale.set(1.65, mh / mr, 0.55);
      m.position.set(mx, -2.5, mz);
      m.layers.set(NOINK);
      R.add(m);
    }

    // 10. 4 Varied Village Cottages (mái rạ, ngói đỏ, ngói rêu, kho thóc) with open valley vista to misty mountains!
    const placeStatic = (obj: THREE.Object3D, x: number, y: number, z: number, ry = 0, sc = 1) => {
      obj.position.set(x, y, z);
      obj.rotation.y = ry;
      obj.scale.setScalar(sc);
      R.add(obj);
    };
    placeStatic(buildCottage("granary"),  -13.5, 0, -20.5,  0.22, 1.02); // Elevated stilt granary
    placeStatic(buildCottage("thatch"),    -5.4, 0, -21.8,  0.14, 1.04); // Thatched-roof cottage ("mái rạ") framing left!
    placeStatic(buildCottage("tileRed"),    6.2, 0, -23.0, -0.08, 1.04); // Terracotta-tile house shifted cleanly right of Shot 1 ear silhouette (D2/C3)!
    placeStatic(buildCottage("tileMoss"),  11.6, 0, -21.0, -0.14, 1.04); // Ochre-wall mossy-roof house behind Shot 04/11!
    placeStatic(buildCottage("thatch"),    17.4, 0, -20.5, -0.18, 1.04); // Thatched house behind lotus pond!

    placeStatic(buildStoneWell(), -2.95, 0, -0.85, 0, 1.05);     // Right behind cat & dog in Shot 05b!
    placeStatic(buildBananaTree(), 5.55, 0, -2.25, 0.25, 1.06);  // Hero painted banana tree (S04 & S11!)
    placeStatic(buildHaystack(), 7.15, 0, -2.30, 0, 1.14);       // Hero golden haystack right beside banana tree!
    placeStatic(buildHaystack(), 10.1, 0, -2.1, 0.5, 0.85);
    placeStatic(buildBananaTree(), -8.8, 0, -1.5, -0.4, 1.02);
    placeStatic(buildBananaTree(), 21.8, 0, -1.4, 0.6, 1.05);

    placeStatic(buildBambooCluster(), -11.5, 0, -6.5, 0, 1.15);
    placeStatic(buildBambooCluster(), 11.4, 0, -17.2, 0.4, 1.12);
    placeStatic(buildBambooCluster(), 24.0, 0, -6.0, -0.3, 1.15);

    // Rustic bamboo fences ("rào tre") lining the courtyard-paddy edge (Req #4!)
    placeStatic(buildBambooFence(3.4), -7.6, 0, -3.08,  0.04, 1.0);
    placeStatic(buildBambooFence(3.0), -1.8, 0, -3.08,  0.02, 1.0);
    placeStatic(buildBambooFence(3.2),  2.8, 0, -3.08, -0.02, 1.0);
    placeStatic(buildBambooFence(3.2),  8.4, 0, -3.08, -0.03, 1.0);

    // Glazed Vietnamese clay jars ("chum sành") clearly visible along bamboo fence & well edges (Req #4!)
    placeStatic(buildClayJar(0.88), -1.38, 0, -2.15,  0.3, 1.0);  // Shifted cleanly outside 01_mo_dau_cu left edge while framing 2-shot/wide!
    placeStatic(buildClayJar(0.68), -1.78, 0, -2.42, -0.4, 1.0);
    placeStatic(buildClayJar(0.88), -3.72, 0, -0.25,  0.2, 1.0);  // Beside stone well (Shot 05b)
    placeStatic(buildClayJar(0.90),  4.25, 0, -2.35, -0.2, 1.0);  // Visible by bamboo fence behind Shot 11 & Shot 04!
    placeStatic(buildClayJar(0.70),  6.35, 0, -1.65,  0.5, 1.0);
    placeStatic(buildClayJar(0.88), 14.30, 0,  0.90,  0.1, 1.0);  // Pond deck corner (Shot 07 / 08)

    // Delicate hand-painted foreground banana frond tip kissing ONLY the very top-left sky corner (100% clear of cậu bé's hat!)
    placeStatic(buildFgBananaFrond(1), -1.04, 1.79, 3.65, 0.08, 0.62);

    // Multi-petal pink lotus clusters STRICTLY inside the lotus pond (x > 11.5 — NEVER in rice paddy!)
    for (const [lx, lz, sc] of [[12.6, -5.4, 1.25], [16.0, -6.7, 1.32], [19.2, -5.2, 1.18], [21.6, -6.2, 1.22]] as const) {
      placeStatic(buildLotusCluster(), lx, 0.01, lz, lx, sc);
    }

    // 11. Articulated 3D Hero Animals & Detached Sandal (with bold #241726 toon outlines & 2-tone cel shading!)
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
    this.fog.near = L.fogNear;
    this.fog.far = L.fogFar;
    scene.fog = this.fog;

    // Warm oblique late-afternoon camera-relative sun (reads L.az=66°, L.el=28° from LIGHTS!)
    const fwd = new THREE.Vector3(...c.look).sub(cam.position).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const azR = (L.az * Math.PI) / 180, elR = (L.el * Math.PI) / 180;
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
    for (const rr of this.riceRows) rr.mesh.position.x = rr.baseX + Math.sin(t * 1.65 + rr.phase) * 0.045;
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

      const rPos: [number, number, number][] = [[-1.55, 0, -1.25], [-0.45, 0, -1.85], [0.55, 0, -1.55]];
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
      fo: FrontOpts, opts?: { scale?: number; roll?: number; shadow?: boolean; shadowY?: number; shadowScale?: number; wideShadow?: boolean },
    ) => {
      const seed = idStr.charCodeAt(0) + idStr.length * 7;
      const blink = lidAt(f, seed);
      const light = lightAngle(false);
      const merged: FrontOpts = { blink, light, seed, ...fo };
      const key = `F|${idStr}|${JSON.stringify(merged)}`;
      places.push({
        key, x, y, z, scale: opts?.scale ?? 1, roll: opts?.roll ?? 0,
        shadow: opts?.shadow !== false, shadowY: opts?.shadowY ?? 0, shadowScale: opts?.shadowScale ?? 1, wideShadow: opts?.wideShadow,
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
        // Fixes C1/C3/C4/D1/D2/D3/D4:
        //  - Move buffalo & roosters clear of Shot 1 sightlines (0 stray chicken legs under coat, 0 sliced rooster on left, 0 dark horn behind right ear!)
        //  - Boy smoothly steps in from left off-frame during pullback (f=36..78) with outstretched open palm demanding pay (look=+0.95)!
        //  - Landlord clutches consistent leather money pouch high at upper-chest level (cleanly ABOVE y=1340 subtitle!) while waving dismissively!
        this.buffalo.root.position.set(-5.8, 0, -2.0);
        this.buffalo.root.rotation.set(0, -0.5, 0);
        this.roosters[0].root.position.set(-4.2, 0, -1.3);
        this.roosters[1].root.position.set(-5.0, 0, -1.7);
        this.roosters[2].root.position.set(4.8, 0, -1.6);

        const enterK = smooth(clamp01((f - 34) / 38));
        const tiX = -1.28 + (1.28 - 0.38) * enterK;
        if (f >= 34) {
          addChar("ti", TI, tiX, 0, 1.8, {
            mode: enterK < 0.96 ? "stroll" : "stand",
            expr: "stern",
            gesture: "demandPay",
            facing: 1,
            look: 0.95,
            phase: t * 1.6,
            tilt: 2.2 + Math.sin(t * 2.2) * 1.4,
            headTilt: Math.sin(t * 3.1) * 2.8,
          });
        }
        const pullBack = smooth(clamp01((f - 48) / 36));
        addChar("ong", ONG_CHU, 0.44, 0, 1.8, {
          expr: "smug",
          gesture: "clutchPouch",
          prop: "pouch",
          facing: -1,
          look: -0.85,
          phase: t * 1.5,
          tilt: (2.0 + pullBack * 3.2) + Math.sin(t * 2.4) * 1.6,
          headTilt: (-2.5 - pullBack * 2.5) + Math.sin(t * 3.2) * 2.6,
        });
        break;
      }
      case 2: { // Quanh sân gạch đỏ, đàn trâu bò, heo hồng với mấy chú gà trống đều ngoái cổ hóng chuyện.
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
      case 3: { // "Tiền đâu mà trả? Con trâu già nhà cậu" — CLOSE-UP ông chủ arguing (glassless + bent elbow inside frame!)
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
        this.pig.root.position.set(-4.5, 0, -0.5);
        this.buffalo.root.position.set(4.15, 0, -1.45);
        this.buffalo.root.rotation.y = -1.75;
        this.buffalo.head.rotation.z = Math.sin(t * 2.6) * 0.08;
        this.buffalo.head.rotation.y = 0.15 * Math.sin(t * 2.0);
        addChar("ti", TI, 3.55, 0, 1.75, {
          expr: "gentleSmile",
          gesture: uShot < 0.22 ? "hips" : "gentleSignal",
          facing: 1,
          phase: t * 1.3,
          tilt: Math.sin(t * 2.4) * 2.0,
          headTilt: 3 + Math.sin(t * 3.2) * 4.2,
        });
        break;
      }
      case 6: { // "Chú trâu đồng liền hừ mũi thật to," — Fixes B1, B2, B3, B4!
        this.buffalo.root.position.set(0.84, 0, -1.15);
        this.buffalo.root.rotation.y = -0.18;
        this.buffalo.root.scale.setScalar(1.04);
        const snortK = smooth(clamp01((f - 548) / 14));
        this.buffalo.head.rotation.z = -0.22 * snortK + 0.08 * smooth(clamp01((f - 564) / 16)) + Math.sin(t * 10) * 0.03;
        this.buffalo.head.rotation.y = 0.04;
        // Compute true 3D world position of the visible front nostril so steam origin stays locked to the nostril at EVERY head angle! (B1)
        this.buffalo.root.updateMatrixWorld(true);
        const nosPos = new THREE.Vector3();
        this.buffalo.nostrilL.getWorldPosition(nosPos);

        const recoiling = f >= 554;
        const recoilShift = recoiling ? 0.08 * smooth(clamp01((f - 554) / 10)) : 0;
        addChar("ong", ONG_CHU, 2.88 + recoilShift, 0, -1.15, {
          mode: recoiling ? "recoil" : "stand",
          expr: recoiling ? "shock" : "suspicious",
          gesture: recoiling ? "recoil" : "hips",
          facing: -1,
          look: -0.95,
          tilt: recoiling ? 4.5 + Math.sin(t * 20) * 1.8 : Math.sin(t * 4) * 1.2,
          headTilt: recoiling ? -4 + Math.sin(t * 16) * 2.4 : 0,
        });
        const stT = clamp01((f - 550) / 36);
        if (f >= 550) {
          const sw = 0.72, sh = 0.44;
          fxs.push({
            key: `snort|${Math.round(stT * 24)}`, cw: 640, ch: 420,
            draw: (p) => fxSnortSteam(p, stT),
            x: nosPos.x + sw * 0.465, y: nosPos.y - 0.02, z: nosPos.z + 0.06, w: sw, h: sh, soft: true,
          });
        }
        break;
      }
      case 7: { // "mèo vàng với chó con đứng chắn ngay lối giếng." — LOW MEDIUM-CLOSE ABOVE subtitle y=1340!
        this.cat.root.position.set(-3.04, 0, 1.32);
        this.cat.root.rotation.y = -1.08;
        this.cat.root.scale.setScalar(1.32);
        this.cat.head.rotation.z = Math.sin(t * 5) * 0.09;
        this.dog.root.position.set(-2.46, 0, 1.38);
        this.dog.root.rotation.y = -1.12;
        this.dog.root.scale.setScalar(1.16);
        this.dog.head.rotation.z = Math.cos(t * 6) * 0.10;
        const skidX = -1.56 - 0.22 * smooth(clamp01(uShot * 2.2));
        addChar("ong", ONG_CHU, skidX, 0, 1.44, {
          mode: "brake", expr: "shock", gesture: "shockBack", facing: -1,
          tilt: Math.sin(t * 16) * 2.2, headTilt: -4 + Math.sin(t * 14) * 3.5,
        });
        break;
      }
      case 8: { // "Ái chà, ông định xù nợ giữa ban ngày à? Cậu bé cày từ sáng sớm đấy!" — closer 58% 2-shot
        addChar("cuba", CU_BA, -0.40, 0, 1.8, {
          expr: "stern", gesture: "pointRight", facing: 1, phase: t * 2.0,
          talkOpen: talkWave(0.55), tilt: 2 + Math.sin(t * 3.4) * 2.2, headTilt: 3 + Math.sin(t * 6.4) * 3.8,
        });
        addChar("ong", ONG_CHU, 0.44, 0, 1.85, {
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
        addChar("cuba", CU_BA, 15.72, 0, 1.6, {
          expr: revealed ? "wink" : "smile",
          gesture: revealed ? "handOverRight" : "hips",
          prop: revealed ? "contract" : null,
          facing: 1,
          tilt: Math.sin(t * 2.6) * 2.2,
          headTilt: (revealed ? 4 : -2) + Math.sin(t * 3.8) * 3.5,
        });
        addChar("ong", ONG_CHU, 16.56, 0, 1.65, {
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
      case 13: { // "Vừa rẽ qua bụi chuối xanh, lão lại vấp phải chú heo hồng rồi ngã lăn kềnh." — Fixes A1, A2, A3, A4!
        // Clear buffalo & roosters completely off Shot 13's left edge so zero grey rump/leg slices in! (Fixes A4)
        this.buffalo.root.position.set(-4.0, 0, -2.5);
        this.roosters[0].root.position.set(-3.2, 0, -1.6);
        this.roosters[1].root.position.set(-4.4, 0, -1.9);
        this.roosters[2].root.position.set(-2.6, 0, -2.0);

        const st = trip11State(f);
        // Clean separation between ông chủ's bent legs (right side ~x=4.88) and pig's snout/chin (x=5.74, z=1.34) (Fixes A1!)
        const px = st.phase === "splat" ? 5.74 : st.pigX;
        const pz = st.phase === "splat" ? 1.34 : st.pigZ;
        const pyaw = st.phase === "splat" ? -2.30 : st.pigYaw;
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
        // Fixes A2: curved dark-brown sandal sits in CLEAR open brick foreground AWAY from pig feet AND AWAY from dust pufflets!
        this.sandal.position.set(...(st.phase === "splat" ? [5.18, 0.015, 2.22] as V3 : st.sandalPos));
        this.sandal.rotation.set(0, 0.48, st.sandalRotZ);
        this.sandal.scale.setScalar(1.18);

        const bare = st.phase !== "run";
        if (st.phase === "splat") {
          const shiver = Math.sin(t * 20) * 2.2;
          addChar("ong", ONG_CHU, st.x + 0.34, st.y, 1.82, {
            mode: "splat", expr: "dazed", barefootLeft: true, headTilt: 8 + shiver,
          }, { shadowY: 0, shadowScale: 1.35, wideShadow: true });
          // Fixes A2 & A3: compact clay-dust pufflets strictly behind torso/hip impact (z=1.58), ZERO dust near cheek or sandal!
          if (st.dustT >= 0 && st.dustT < 1) {
            fxs.push({
              key: `dust|${Math.round(st.dustT * 28)}`, cw: 760, ch: 460,
              draw: (p) => fxDustBurst(p, st.dustT),
              x: st.x + 0.48, y: 0.42, z: 1.58, w: 1.78, h: 1.02, soft: false,
            });
          }
          const stRot = (t * 1.6) % 1;
          fxs.push({
            key: `stars|${Math.round(stRot * 24)}`, cw: 420, ch: 210,
            draw: (p) => fxStars(p, stRot),
            x: st.x + 0.06, y: 0.72, z: 1.96, w: 0.84, h: 0.42,
          });
        } else {
          addSideChar("ong", ONG_CHU, st.x, st.y, 1.85, true, {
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
      case 14: { // Shot 12a: Bà cụ hands red-stamped "HỢP ĐỒNG" ledger directly to cậu bé
        const handed = uShot > 0.52;
        this.pig.root.position.set(5.6, 0, -0.5);
        this.sandal.visible = true;
        this.sandal.position.set(4.56, 0.02, 2.42);
        addChar("cuba", CU_BA, 2.72, 0, 1.94, {
          expr: "smile", gesture: "handOverRight", prop: handed ? null : "contract", facing: 1,
          tilt: 2 * Math.sin(uShot * Math.PI), headTilt: 3 * Math.sin(t * 4),
        });
        addChar("ti", TI, 3.68, 0, 1.9, {
          expr: "gentleSmile", gesture: "receiveLeft", prop: handed ? "contract" : null, facing: -1,
          tilt: -2 * Math.sin(uShot * Math.PI), headTilt: -2 + Math.sin(t * 4.5) * 3,
        });
        addChar("ong", ONG_CHU, 4.50, 0, 1.95, {
          mode: "sitDazed", expr: "dazed", barefootLeft: true, facing: -1,
          tilt: Math.sin(t * 8) * 3.2, headTilt: Math.sin(t * 9) * 5,
        });
        break;
      }
      case 15: { // Shot 12b: Cậu bé holds unclipped "HỢP ĐỒNG" talking calmly; crying ông chủ sits trembling rubbing bump
        this.pig.root.position.set(5.7, 0, -0.55);
        this.sandal.visible = true;
        this.sandal.position.set(4.30, 0.02, 2.42);
        addChar("ti", TI, 3.44, 0, 1.9, {
          expr: "smile", gesture: "handOverRight", prop: "contract", facing: 1,
          talkOpen: talkWave(0.62), tilt: Math.sin(t * 3.2) * 2.2, headTilt: 2 + Math.sin(t * 5) * 3.5,
        });
        addChar("ong", ONG_CHU, 4.28, 0, 1.9, {
          mode: "sitDazed", expr: "cry", barefootLeft: true, facing: -1,
          tilt: Math.sin(t * 16) * 2.4, headTilt: -4 + Math.sin(t * 12) * 3.5,
        });
        break;
      }
      case 16: { // Shot 13a: "Bị cả làng nhìn chằm chằm," — spaced so FULL buffalo head is 100% uncovered!
        this.buffalo.root.position.set(-0.08, 0, -0.55);
        this.buffalo.root.rotation.y = -1.55;
        this.buffalo.root.scale.setScalar(1.08);
        this.buffalo.head.rotation.z = Math.sin(t * 3.5) * 0.06;
        this.pig.root.position.set(0.88, 0, -0.25);
        this.pig.root.rotation.y = -1.62;
        this.pig.head.rotation.z = Math.cos(t * 4.5) * 0.08;
        this.roosters[0].root.position.set(-0.08, 0, 2.15);
        this.roosters[0].root.rotation.y = -1.55;
        this.roosters[0].head.rotation.z = Math.sin(t * 6) * 0.12;

        const lean = smooth(uShot) * 2.5;
        addChar("v1", VILLAGER_1, -0.62, 0, 1.54, { expr: "stern", gesture: "crossed", facing: 0, blink: 0, tilt: lean, headTilt: Math.sin(t * 3.2) * 2.5 });
        addChar("cuba", CU_BA, 0.42, 0, 1.46, { expr: "stern", gesture: "hips", facing: 0, blink: 0, tilt: Math.sin(t * 2.8) * 1.8, headTilt: Math.cos(t * 3.4) * 2.5 });
        addChar("v2", VILLAGER_2, 1.24, 0, 1.54, { expr: "stern", gesture: "crossed", facing: 0, blink: 0, tilt: -lean, headTilt: Math.sin(t * 3.6) * 2.5 });
        break;
      }
      case 17: { // Shot 13b: "lão run rẩy rút nguyên xấp tiền trả đủ gấp đôi."
        this.pig.root.position.set(5.6, 0, -0.6);
        this.sandal.visible = true;
        this.sandal.position.set(4.24, 0.02, 2.42);
        addChar("ti", TI, 3.24, 0, 1.9, { expr: "grin", gesture: "receiveRight", facing: 1, tilt: 2 + Math.sin(t * 3.5) * 2, headTilt: Math.sin(t * 4.2) * 3 });
        addChar("ong", ONG_CHU, 4.08, 0, 1.9, {
          expr: "cry", gesture: "handOverLeft", prop: "cash", barefootLeft: true, facing: -1,
          tilt: -4 + Math.sin(t * 28) * 2.4, headTilt: -3 + Math.sin(t * 22) * 3,
        });
        break;
      }
      case 18: { // Shot 14a: "Cậu bé cười tít mắt," — holds cash cleanly to side (ZERO face overlap!), bà cụ claps!
        addChar("ti", TI, 2.36, 0, 1.9, {
          expr: "laugh", gesture: "cheerSide", prop: "cash", facing: 1,
          tilt: Math.sin(t * 6.5) * 3.5, headTilt: Math.sin(t * 7.5) * 5,
        });
        addChar("cuba", CU_BA, 3.16, 0, 1.85, {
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
      case 20: { // Shot 14c: "cho đàn gà trống!" — 2.46s PUNCHLINE HOLD: ông chủ hopping on 1 foot crying; roosters cleanly ABOVE subtitle!
        this.pig.root.position.set(2.9, 0, -0.5);
        const fleeX = 5.10 + uShot * 0.65;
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

    // ---- Ground Multiply Purple-Tinted Oblique Afternoon Shadows under EVERY character card ("bóng ngả tím" — Req #3!) ----
    const hl = Math.hypot(this.sunDir.x, this.sunDir.z) || 1;
    const ox = -this.sunDir.x / hl, oz = -this.sunDir.z / hl;
    const sRot = Math.atan2(-ox, -oz);
    const contactHex = hexOf([0.28, 0.19, 0.42], 0.90);
    const tailHex = hexOf([0.48, 0.36, 0.66], 0.72);
    for (const pl of places) {
      if (!pl.shadow) continue;
      const sc = (pl.shadowScale ?? 1) * (pl.scale ?? 1);
      const sy = pl.shadowY ?? 0;
      if (pl.wideShadow) {
        // Snug wide horizontal ground shadow strictly beneath sprawled head, torso & hip contact points (Fixes A3!)
        fxs.push({
          key: `blob|contact|${contactHex}`, cw: 128, ch: 128,
          draw: (p) => fxContact(p, contactHex),
          x: pl.x - 0.06, y: sy + 0.018, z: pl.z + 0.02,
          w: 1.48 * sc, h: 0.44 * sc, flat: true, rot: 0,
        });
        fxs.push({
          key: `blob|contact|${tailHex}`, cw: 128, ch: 128,
          draw: (p) => fxContact(p, tailHex),
          x: pl.x + ox * 0.24 - 0.06, y: sy + 0.014, z: pl.z + oz * 0.24,
          w: 1.62 * sc, h: 0.62 * sc, flat: true, rot: 0,
        });
        continue;
      }
      fxs.push({
        key: `blob|shadow|${tailHex}`, cw: 128, ch: 256,
        draw: (p) => fxShadow(p, tailHex),
        x: pl.x + ox * 0.66 * sc, y: sy + 0.014, z: pl.z + oz * 0.66 * sc,
        w: 0.76 * sc, h: 2.10 * sc, flat: true, rot: sRot,
      });
      fxs.push({
        key: `blob|contact|${contactHex}`, cw: 128, ch: 128,
        draw: (p) => fxContact(p, contactHex),
        x: pl.x + ox * 0.04 * sc, y: sy + 0.018, z: pl.z + oz * 0.04 * sc,
        w: 0.86 * sc, h: 0.48 * sc, flat: true, rot: sRot,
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
