// Masterpiece v8 Stylized PBR-Cel Lighting Shader for every world material:
//   albedo * (sculpted 2-tone sun/shade + warm bounce + up to 8 real local PointLights)
//   + stylized Blinn-Phong sun & local-lamp specular sheen (with night/rain wet reflections!)
//   + crisp Fresnel silhouette rim light
//   + distance-based Volumetric Aerial Perspective + Mie sun forward-scattering haze!
import * as THREE from "three";

export const TONE = {
  uLitCol: { value: new THREE.Vector3(1.52, 1.46, 1.32) },
  uShadeCol: { value: new THREE.Vector3(0.34, 0.39, 0.56) },
  uShadeLift: { value: new THREE.Vector3(0.048, 0.064, 0.125) },
  uLambert: { value: 0.36 },
  uSideK: { value: 0.84 },
  uTerm: { value: 0.22 },
  uBounce: { value: new THREE.Vector3(0.04, 0.032, 0.025) },
  uSat: { value: 1.15 },
  uRimCol: { value: new THREE.Vector3(1.0, 0.96, 0.84) },
  uRimStr: { value: 0.34 },
  uIndoor: { value: 0.0 },
  // v8 Masterpiece Atmosphere & Specular/Wetness uniforms
  uAtmoCol: { value: new THREE.Vector3(0.58, 0.74, 0.96) },
  uAtmoSunCol: { value: new THREE.Vector3(1.0, 0.94, 0.78) },
  uAtmoNear: { value: 18.0 },
  uAtmoFar: { value: 135.0 },
  uAtmoStr: { value: 0.42 },
  uWet: { value: 0.12 },
  uSpecBoost: { value: 1.0 },
};

/** Character-card uniforms shared with cardshade.ts; Location3D keeps them in sync with LIGHTS every frame. */
export const CHAR = {
  uCharTint: { value: new THREE.Vector3(1.0, 0.98, 0.96) },
  uCharShade: { value: 0.91 },
  uGrad: { value: 0.07 },
  uBodyGrad: { value: 0.15 },
  uSideTint: { value: new THREE.Vector3(0.90, 0.92, 0.99) },
  uCharRimCol: { value: new THREE.Vector3(1.0, 0.96, 0.82) },
  uCharRimStr: { value: 0.34 },
  uSunDirV: { value: new THREE.Vector3(0.4, 0.6, 0.7) },
  uLampCount: { value: 0 },
  uLampPos: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
  uLampCol: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
  uLampDist: { value: new Float32Array(8) },
};

// Capture directional light 0 shadow visibility inside Three's light loop.
export const LFB = THREE.ShaderChunk.lights_fragment_begin
  .replace(
    "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]",
    "sunVis = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]",
  )
  .replace(
    "vDirectionalShadowCoord[ i ] ) : 1.0;",
    "vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= sunVis;",
  );
if (!LFB.includes("directLight.color *= sunVis")) throw new Error("shade.ts: three lights_fragment_begin changed");

// Direct shadow-only prelude for twoTone materials: skips Three.js's built-in 8-point-light + 3-dir-light
// Phong/Lambert evaluation whose reflectedLight output is completely overwritten by TWO_TONE below.
const FAST_SUN_VIS = /* glsl */ `
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
float sunVis = 1.0;
#if NUM_DIR_LIGHTS > 0 && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( directionalLights[ 0 ].color != vec3( 0.0 ) && receiveShadow ) {
    DirectionalLightShadow dShadow = directionalLightShadows[ 0 ];
    sunVis = getShadow( directionalShadowMap[ 0 ], dShadow.shadowMapSize, dShadow.shadowIntensity, dShadow.shadowBias, dShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
  }
#endif
`;

const TWO_TONE = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunV = directionalLights[ 0 ].direction;
  vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float ndl = max( dot( geometryNormal, sunV ), 0.0 );
  // Indoors, soften directional harshness slightly so ceilings/walls stay richly lit without harsh shadow stripes
  float sunTerm = mix( sunVis, 0.38 + 0.62 * sunVis, uIndoor * 0.55 ) * smoothstep( 0.0, uTerm, ndl );
  float upDot = dot( geometryNormal, upV );
  float skyK = mix( uSideK, 1.0, 0.5 + 0.5 * upDot );
  vec3 lit = uLitCol * mix( 1.0, ndl, uLambert );
  float facing = max( dot( geometryNormal, geometryViewDir ), 0.0 );
  float lumAlb = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 alb = max( mix( vec3( lumAlb ), diffuseColor.rgb, uSat ), 0.0 );

  // Effective surface gloss: static material sheen + night/rain wetness on upward-facing roads/stones
  float wetUp = smoothstep( 0.45, 0.92, upDot ) * uWet * WET_K;
  float effSpec = ( SPEC_K + wetUp * 0.58 ) * uSpecBoost;
  float effPow = mix( SPEC_POW, max( SPEC_POW, 38.0 ), wetUp );

  // Stylized sun/moon Blinn-Phong specular glint (soft quantized cel-glint + smooth sheen)
  vec3 sunHalf = normalize( sunV + geometryViewDir );
  float sunSpecRaw = pow( max( dot( geometryNormal, sunHalf ), 0.0 ), effPow );
  float sunSpecCel = smoothstep( 0.25, 0.68, sunSpecRaw ) * 0.55 + sunSpecRaw * 0.45;
  vec3 specLight = uRimCol * effSpec * sunSpecCel * ( 0.22 + 0.78 * sunTerm ) * 0.52;

  // Stylized warm/local point lights (streetlamps, neon signs, campfires, fireplaces, ceiling lamps)
  vec3 ptLight = vec3( 0.0 );
  #if NUM_POINT_LIGHTS > 0
  {
    IncidentLight pl;
    float pRaw;
    float pStep;
    float pWrap;
    vec3 pHalf;
    float pSpec;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], geometryPosition, pl );
      if ( pl.visible ) {
        pRaw = dot( geometryNormal, pl.direction );
        pStep = smoothstep( -0.10, 0.42, pRaw );
        pWrap = clamp( pRaw * 0.5 + 0.5, 0.0, 1.0 );
        ptLight += pl.color * ( 0.72 * pStep + 0.28 * pWrap );
        // Local specular reflections on wet streets, wood floors, metal, water & marble!
        pHalf = normalize( pl.direction + geometryViewDir );
        pSpec = pow( max( dot( geometryNormal, pHalf ), 0.0 ), max( 16.0, effPow * 0.75 ) );
        specLight += pl.color * pSpec * effSpec * ( 0.48 + wetUp * 0.85 );
      }
    }
    #pragma unroll_loop_end
    // Soft Reinhard compression keeps warm/neon light pools vibrant without scorching ceilings into bloom
    ptLight = ptLight / ( vec3( 1.0 ) + ptLight * 0.92 );
  }
  #endif

  // Cap specular gracefully below blinding washout while keeping gleaming wet reflections vivid
  specLight = specLight / ( vec3( 1.0 ) + specLight * 1.15 );

  // Handcrafted miniature tactile grain: tiny matte-clay micro-variation so surfaces feel crafted, not flat plastic
  vec3 gp = floor( geometryPosition * 95.0 + geometryNormal * 7.0 );
  float craftTooth = fract( sin( dot( gp, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ) - 0.5;
  alb *= ( 1.0 + craftTooth * 0.032 );

  // v12 Ultra-Cinema 3-band stylized terminator + warm subsurface glow along light/shadow border!
  float termBand = smoothstep( 0.0, 0.5, sunTerm ) * ( 1.0 - smoothstep( 0.5, 1.0, sunTerm ) );
  vec3 sssWarmth = mix( vec3( 1.0, 0.62, 0.38 ), uRimCol, 0.42 ) * termBand * 0.17 * ( 1.0 - uIndoor * 0.40 );

  // Sculpted Fresnel rim light on 3D edges so silhouettes separate crisply from backgrounds
  float fresnel = pow( 1.0 - facing, 2.55 );
  float rimMask = ( 0.44 + 0.56 * smoothstep( -0.35, 0.75, dot( geometryNormal, sunV ) ) ) * ( 0.38 + 0.62 * sunVis );
  vec3 rim = uRimCol * ( uRimStr * 1.18 ) * fresnel * rimMask * ( 1.0 - smoothstep( 0.74, 0.98, abs( upDot ) ) * 0.62 );
  // Subtle cool sky-sheen along top beveled edges for Pixar/Shinkai sculptural polish
  vec3 skySheen = mix( uShadeCol, uLitCol, 0.55 ) * pow( 1.0 - facing, 3.2 ) * smoothstep( 0.18, 0.85, upDot ) * 0.19;

  // Warm ground bounce into shadow undersides
  vec3 bounceFill = uBounce * ( 0.42 + 0.58 * facing ) * clamp( 1.0 - upDot, 0.0, 1.0 ) * ( 1.0 - sunTerm * 0.68 );

  vec3 baseLight = mix( uShadeCol, lit, sunTerm ) * skyK + bounceFill + ptLight + sssWarmth;
  vec3 shaded = alb * baseLight + uShadeLift * LIFT_K * ( 1.0 - sunTerm ) + rim + skySheen + specLight;

  // Volumetric Atmospheric Aerial Perspective + Mie forward-scattering sun haze (instant 3-layer cinema depth!)
  float viewDist = length( geometryPosition );
  float atmoScale = mix( 1.0, 0.16, uIndoor );
  float atmoT = smoothstep( uAtmoNear, uAtmoFar, viewDist ) * uAtmoStr * atmoScale;
  float sunScatter = pow( max( dot( -geometryViewDir, sunV ), 0.0 ), 4.5 );
  vec3 hazeCol = mix( uAtmoCol, uAtmoSunCol, clamp( sunScatter * 0.82, 0.0, 1.0 ) );
  shaded = mix( shaded, hazeCol, clamp( atmoT, 0.0, 0.82 ) );

  reflectedLight.directDiffuse = shaded;
  reflectedLight.indirectDiffuse = vec3( 0.0 );
  reflectedLight.directSpecular = vec3( 0.0 );
  reflectedLight.indirectSpecular = vec3( 0.0 );
}
#endif
`;

const DECL = `#include <common>
uniform vec3 uLitCol; uniform vec3 uShadeCol; uniform vec3 uShadeLift;
uniform float uLambert; uniform float uSideK; uniform float uTerm;
uniform vec3 uBounce; uniform float uSat;
uniform vec3 uRimCol; uniform float uRimStr; uniform float uIndoor;
uniform vec3 uAtmoCol; uniform vec3 uAtmoSunCol;
uniform float uAtmoNear; uniform float uAtmoFar; uniform float uAtmoStr;
uniform float uWet; uniform float uSpecBoost;`;

export type TwoToneOpts = {
  specK?: number;   // material specular sheen intensity (0.08 matte .. 0.85 water/chrome)
  specPow?: number; // specular sharpness exponent (14..64)
  wetK?: number;    // wetness sensitivity on upward-facing surfaces (0..1)
};

/** Lambert/Phong -> Masterpiece v8 stylized PBR-cel shader with specular sheen, wet reflections,
 * warm/neon point lights, Fresnel rim, and volumetric aerial perspective haze. */
export function twoTone<T extends THREE.MeshLambertMaterial | THREE.MeshPhongMaterial>(
  m: T,
  liftK = 1,
  opts: TwoToneOpts = {},
): T {
  const specK = opts.specK ?? 0.14;
  const specPow = opts.specPow ?? 24;
  const wetK = opts.wetK ?? 0.35;
  const prevCompile = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh: any, renderer: any) => {
    (prevCompile as any)?.call(m, sh, renderer);
    Object.assign(sh.uniforms, TONE);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        DECL +
          `\n#define LIFT_K ${liftK.toFixed(3)}` +
          `\n#define SPEC_K ${specK.toFixed(3)}` +
          `\n#define SPEC_POW ${specPow.toFixed(1)}` +
          `\n#define WET_K ${wetK.toFixed(3)}`,
      )
      .replace(
        "#include <lights_fragment_begin>",
        `#if NUM_DIR_LIGHTS > 0\n${FAST_SUN_VIS}\n#else\nfloat sunVis = 1.0;\n${LFB}\n#endif`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        `#if NUM_DIR_LIGHTS == 0\n#include <lights_fragment_maps>\n#endif`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#if NUM_DIR_LIGHTS == 0\n#include <lights_fragment_end>\n#else\n${TWO_TONE}\n#endif`,
      );
  };
  m.customProgramCacheKey = () =>
    `twoTone10_${liftK.toFixed(2)}_${specK.toFixed(2)}_${specPow.toFixed(0)}_${wetK.toFixed(2)}|` +
    (prevKey ? prevKey.call(m) : m.type);
  return m;
}

const CLAY_MAT_CACHE = new Map<string, THREE.MeshPhongMaterial>();
/** Cached handcrafted matte-clay / painted-vinyl material sharing the scene's stylized lighting. */
export function clayMat(color: string, opts: { specK?: number; specPow?: number; emissive?: string; liftK?: number } = {}): THREE.MeshPhongMaterial {
  const key = `${color}|${opts.specK ?? 0.11}|${opts.specPow ?? 18}|${opts.emissive ?? ""}|${opts.liftK ?? 0.85}`;
  let m = CLAY_MAT_CACHE.get(key);
  if (!m) {
    m = twoTone(
      new THREE.MeshPhongMaterial({
        color,
        shininess: opts.specPow ?? 18,
        ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: 0.4 } : {}),
      }),
      opts.liftK ?? 0.85,
      { specK: opts.specK ?? 0.11, specPow: opts.specPow ?? 18, wetK: 0.04 },
    );
    CLAY_MAT_CACHE.set(key, m);
  }
  return m;
}

// ---------------- tone-map inversion ----------------
const neutral = (c: number[]) => {
  const x = Math.min(c[0], c[1], c[2]), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  const v = c.map((k) => k - off), peak = Math.max(v[0], v[1], v[2]), S = 0.76;
  if (peak < S) return v;
  const d = 1 - S, np = 1 - (d * d) / (peak + d - S), g = 1 - 1 / (0.15 * (peak - np) + 1);
  return v.map((k) => ((k * np) / peak) * (1 - g) + np * g);
};

export const untone = (target: THREE.ColorRepresentation, out = new THREE.Color()) => {
  const t = new THREE.Color(target);
  const tt = [t.r, t.g, t.b].map((k) => Math.min(k, 0.985));
  let c = tt.slice();
  for (let i = 0; i < 60; i++) {
    const y = neutral(c);
    c = c.map((k, j) => Math.max(0, k + (tt[j] - y[j])));
  }
  return out.setRGB(c[0], c[1], c[2]);
};
