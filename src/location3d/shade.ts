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
  float rawNdl = dot( geometryNormal, sunV );
  float ndl = max( rawNdl, 0.0 );
  // v56 Crisp two-tone painted cel terminator (matches v55-village/shade.ts — clean sunlit planes vs velvety shaded faces!)
  float softTerm = smoothstep( 0.0, max( uTerm * 0.62, 0.095 ), ndl );
  float physDiff = mix( softTerm, pow( ndl, 0.82 ), 0.16 );
  float sunTerm = mix( sunVis, 0.40 + 0.60 * sunVis, uIndoor * 0.52 ) * physDiff;
  float upDot = dot( geometryNormal, upV );
  float hemiT = clamp( upDot * 0.5 + 0.5, 0.0, 1.0 );
  float skyK = mix( uSideK, 1.04, hemiT );
  vec3 lit = uLitCol * mix( 0.96, 0.84 + 0.24 * ndl, uLambert );
  float facing = max( dot( geometryNormal, geometryViewDir ), 0.0 );
  float lumAlb = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 alb = max( mix( vec3( lumAlb ), diffuseColor.rgb, uSat ), 0.0 );

  // World-space spatially varying organic rain/night puddle mask on upward-facing outdoor surfaces
  float wetUp = smoothstep( 0.50, 0.92, upDot ) * uWet * WET_K;
  float puddle = 0.0;
  if ( wetUp > 0.02 ) {
    vec2 wp2 = vTwoToneWp.xz;
    float p1 = sin( wp2.x * 0.62 + cos( wp2.y * 0.54 ) * 1.7 ) * cos( wp2.y * 0.58 - sin( wp2.x * 0.46 ) * 1.5 );
    float p2 = sin( wp2.x * 1.48 - wp2.y * 1.24 ) * 0.34;
    puddle = smoothstep( 0.14, 0.56, ( p1 * 0.5 + 0.5 ) + p2 * 0.28 ) * wetUp;
    // Physically accurate wet darkening of porous stone/asphalt inside puddles
    alb *= ( 1.0 - puddle * 0.34 );
  }

  // Matte illustrated cel sheen (only metals & puddles gleam strongly — wood/stone/walls stay painterly matte!)
  float f0 = mix( 0.03, 0.52, METAL_K );
  float schlick = f0 + ( 1.0 - f0 ) * pow( 1.0 - facing, 3.8 );
  float effSpec = ( SPEC_K * 0.55 + puddle * 0.90 + wetUp * 0.15 ) * uSpecBoost;
  float effPow = mix( SPEC_POW, 84.0, clamp( puddle * 1.2, 0.0, 1.0 ) );
  // Metallic surfaces tint specular highlights toward their own albedo; dielectrics stay clean light-colored
  vec3 specTint = mix( vec3( 1.0 ), clamp( alb * 1.35 + vec3( 0.18 ), vec3( 0.35 ), vec3( 1.25 ) ), METAL_K );

  // Subtle illustrated sun specular highlight
  vec3 sunHalf = normalize( sunV + geometryViewDir );
  float ndh = max( dot( geometryNormal, sunHalf ), 0.0 );
  float sunSpec = pow( ndh, effPow ) * ( 0.68 + 0.32 * smoothstep( 0.25, 0.72, pow( ndh, effPow * 0.55 ) ) );
  vec3 specLight = uRimCol * specTint * effSpec * sunSpec * ( 0.18 + 0.82 * sunTerm ) * ( 0.45 + 0.55 * schlick );

  // Sky dome & horizon Fresnel reflection on wet puddles, glass, polished marble, wood & brushed metal
  vec3 envSkyCol = mix( uAtmoCol * 1.42, uLitCol * 0.72, 0.42 ) * mix( 0.88, 1.42, hemiT );
  float envMask = clamp( puddle * 1.12 + METAL_K * 0.48 + max( SPEC_K - 0.32, 0.0 ) * 0.55, 0.0, 1.0 );
  vec3 envRefl = envSkyCol * specTint * ( schlick * 0.82 + puddle * 0.22 ) * envMask * ( 0.40 + 0.60 * smoothstep( -0.1, 0.8, upDot ) );

  // Real local point lights (streetlamps, neon signs, chandeliers, pendant lamps, firelight)
  vec3 ptLight = vec3( 0.0 );
  #if NUM_POINT_LIGHTS > 0
  {
    IncidentLight pl;
    float pRaw;
    float pDiff;
    float pWrap;
    vec3 pHalf;
    float pSpec;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], geometryPosition, pl );
      if ( pl.visible ) {
        pRaw = dot( geometryNormal, pl.direction );
        pDiff = smoothstep( -0.18, 0.62, pRaw );
        pWrap = clamp( pRaw * 0.45 + 0.55, 0.0, 1.0 );
        ptLight += pl.color * ( 0.70 * pDiff + 0.30 * pWrap );
        pHalf = normalize( pl.direction + geometryViewDir );
        pSpec = pow( max( dot( geometryNormal, pHalf ), 0.0 ), max( 18.0, effPow * 0.82 ) );
        specLight += pl.color * specTint * pSpec * effSpec * ( 0.52 + puddle * 1.85 + wetUp * 0.40 );
      }
    }
    #pragma unroll_loop_end
    ptLight = ptLight / ( vec3( 1.0 ) + ptLight * 0.88 );
  }
  #endif

  // Graceful specular highlight roll-off (gleaming wet reflections without blowing into harsh white blobs)
  specLight = specLight / ( vec3( 1.0 ) + specLight * 1.08 );

  // Fine world-locked micro-tooth variation (stable across camera moves — zero screen swimming!)
  vec3 gp = floor( vTwoToneWp * 42.0 + geometryNormal * 3.0 );
  float craftTooth = fract( sin( dot( gp, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ) - 0.5;
  alb *= ( 1.0 + craftTooth * 0.024 );

  // Soft warm terminator scatter + realistic translucent leaf backlighting for foliage!
  float termBand = smoothstep( 0.0, 0.52, sunTerm ) * ( 1.0 - smoothstep( 0.52, 1.0, sunTerm ) );
  vec3 sssWarmth = mix( vec3( 1.0, 0.66, 0.42 ), uRimCol, 0.45 ) * termBand * 0.13 * ( 1.0 - uIndoor * 0.42 );
  vec3 leafTrans = vec3( 0.0 );
  if ( FOLIAGE_K > 0.05 ) {
    float backLit = pow( clamp( dot( -sunV, geometryViewDir ) * 0.5 + 0.5, 0.0, 1.0 ), 2.2 );
    float canopyTop = smoothstep( -0.25, 0.85, upDot );
    leafTrans = alb * mix( uLitCol, vec3( 1.25, 1.32, 0.55 ), 0.35 ) * FOLIAGE_K * ( 0.20 * backLit + 0.16 * canopyTop ) * ( 0.35 + 0.65 * sunVis );
  }

  // Subtle sculptural Fresnel rim light + v33 Pixar/Blender edge-bevel catch-light on architectural corners!
  float fresnel = pow( 1.0 - facing, 2.85 );
  float rimMask = ( 0.40 + 0.60 * smoothstep( -0.35, 0.75, rawNdl ) ) * ( 0.35 + 0.65 * sunVis );
  vec3 rim = uRimCol * ( uRimStr * 0.96 ) * fresnel * rimMask * ( 1.0 - smoothstep( 0.72, 0.98, abs( upDot ) ) * 0.62 );
  vec3 skySheen = mix( uShadeCol, uLitCol, 0.58 ) * pow( 1.0 - facing, 3.2 ) * smoothstep( 0.18, 0.88, upDot ) * 0.18;
  // Screen-space normal curvature catches sunlit specular along roof eaves, window trim, stone blocks & counters
  float edgeCurv = clamp( length( fwidth( geometryNormal ) ) * 1.45, 0.0, 1.0 );
  float edgeBevel = smoothstep( 0.14, 0.72, edgeCurv ) * ( 1.0 - FOLIAGE_K * 0.85 );
  vec3 bevelGlow = mix( uLitCol * 0.65, uRimCol, 0.55 ) * edgeBevel * ( 0.075 + 0.115 * sunTerm + 0.06 * METAL_K ) * ( 0.45 + 0.55 * facing );

  // Hemisphere ground bounce into underside shadow crevices + gentle vertical sunlit lift on tall facades
  vec3 bounceFill = uBounce * ( 0.52 + 0.48 * facing ) * clamp( 1.0 - upDot, 0.0, 1.0 ) * ( 1.0 - sunTerm * 0.58 );
  float heightLift = mix( 0.95, 1.06, smoothstep( 0.2, 7.5, max( vTwoToneWp.y, 0.0 ) ) ) * ( 1.0 - uIndoor * 0.55 ) + uIndoor * 0.55;
  // Soft cool-to-warm sky hemisphere fill so shadow sides have dimensional depth instead of flat mud
  vec3 hemiShade = uShadeCol * mix( 0.82, 1.15, hemiT );

  vec3 baseLight = ( mix( hemiShade, lit, sunTerm ) * skyK * heightLift ) + bounceFill + ptLight + sssWarmth;
  vec3 shaded = alb * baseLight + leafTrans + uShadeLift * LIFT_K * ( 1.0 - sunTerm ) + rim + skySheen + bevelGlow + specLight + envRefl;

  // Volumetric Atmospheric Aerial Perspective + Mie forward-scattering sun haze (3-layer cinema depth!)
  float viewDist = length( geometryPosition );
  float atmoScale = mix( 1.0, 0.14, uIndoor );
  float atmoT = smoothstep( uAtmoNear, uAtmoFar, viewDist ) * uAtmoStr * atmoScale;
  float sunScatter = pow( max( dot( -geometryViewDir, sunV ), 0.0 ), 4.2 );
  vec3 hazeCol = mix( uAtmoCol, uAtmoSunCol, clamp( sunScatter * 0.86, 0.0, 1.0 ) );
  shaded = mix( shaded, hazeCol, clamp( atmoT, 0.0, 0.80 ) );

  reflectedLight.directDiffuse = shaded;
  reflectedLight.indirectDiffuse = vec3( 0.0 );
  reflectedLight.directSpecular = vec3( 0.0 );
  reflectedLight.indirectSpecular = vec3( 0.0 );
}
#endif
`;

const DECL = `#include <common>
varying vec3 vTwoToneWp;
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
  metalK?: number;  // metallic Fresnel tinting (0 dielectric .. 0.85 brushed steel/brass)
  foliage?: number; // translucent backlit foliage subsurface scattering (0..1)
};

/** Lambert/Phong -> v28 Photorealistic Stylized PBR-Filmic shader with world-space wet puddles,
 * metallic clearcoat reflections, backlit foliage translucency, warm/neon point lights, and aerial haze. */
export function twoTone<T extends THREE.MeshLambertMaterial | THREE.MeshPhongMaterial>(
  m: T,
  liftK = 1,
  opts: TwoToneOpts = {},
): T {
  const specK = opts.specK ?? 0.14;
  const specPow = opts.specPow ?? 24;
  const wetK = opts.wetK ?? 0.35;
  const metalK = opts.metalK ?? 0.0;
  const foliage = opts.foliage ?? 0.0;
  const prevCompile = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh: any, renderer: any) => {
    (prevCompile as any)?.call(m, sh, renderer);
    Object.assign(sh.uniforms, TONE);
    const wpAssign = `vec4 ttWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          ttWp = instanceMatrix * ttWp;
        #endif
        vTwoToneWp = ( modelMatrix * ttWp ).xyz;`;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTwoToneWp;");
    if (sh.vertexShader.includes("gl_Position = projectionMatrix * mvPosition;")) {
      sh.vertexShader = sh.vertexShader.replace(
        "gl_Position = projectionMatrix * mvPosition;",
        `${wpAssign}\n        gl_Position = projectionMatrix * mvPosition;`,
      );
    } else {
      sh.vertexShader = sh.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>\n        ${wpAssign}`,
      );
    }
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        DECL +
          `\n#define LIFT_K ${liftK.toFixed(3)}` +
          `\n#define SPEC_K ${specK.toFixed(3)}` +
          `\n#define SPEC_POW ${specPow.toFixed(1)}` +
          `\n#define WET_K ${wetK.toFixed(3)}` +
          `\n#define METAL_K ${metalK.toFixed(3)}` +
          `\n#define FOLIAGE_K ${foliage.toFixed(3)}`,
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
    `twoTone28_${liftK.toFixed(2)}_${specK.toFixed(2)}_${specPow.toFixed(0)}_${wetK.toFixed(2)}_${metalK.toFixed(2)}_${foliage.toFixed(2)}|` +
    (prevKey ? prevKey.call(m) : m.type);
  return m;
}

// Dedicated warm illustrated character shader (v18): eliminates dead-gray indoor shadow washout
// and glossy PVC plastic sheen. Combines wrapped half-Lambert portrait key lighting, warm peach
// subsurface terminator bleed, soft gouache surface grain, and velvety silhouette Fresnel rim.
const CHAR_TOON = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunV = directionalLights[ 0 ].direction;
  vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  // Blend scene sun direction with a soft upper-3/4 camera-relative studio portrait key
  // so characters stay warm & luminous even indoors under roofs/ceilings!
  vec3 studioKey = normalize( vec3( 0.42, 0.62, 0.66 ) );
  vec3 keyDir = normalize( mix( sunV, studioKey, mix( 0.42, 0.78, uIndoor ) ) );

  float ndl = dot( geometryNormal, keyDir );
  // Wrapped half-Lambert -> lush painterly 2.5-band gradient (zero harsh plastic cliff)
  float wrap = clamp( ndl * 0.52 + 0.54, 0.0, 1.0 );
  float litBand = smoothstep( 0.34, 0.72, wrap );
  float upDot = dot( geometryNormal, upV );
  float facing = max( dot( geometryNormal, geometryViewDir ), 0.0 );

  float lumAlb = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 alb = max( mix( vec3( lumAlb ), diffuseColor.rgb, max( uSat, 1.14 ) ), 0.0 );

  // Subtle hand-crafted gouache / matte-clay fine tooth (zero shiny PVC smoothness)
  vec3 gp = floor( geometryPosition * 120.0 + geometryNormal * 6.0 );
  float tooth = fract( sin( dot( gp, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ) - 0.5;
  alb *= ( 1.0 + tooth * 0.022 );

  // Soft warm sunlit key vs rich rosy/plum shadow (never dead blue-gray!)
  vec3 sceneWarm = clamp( uLitCol * 0.78, vec3( 0.88, 0.84, 0.78 ), vec3( 1.24, 1.16, 1.04 ) );
  vec3 litCol = mix( vec3( 1.06, 1.02, 0.96 ), sceneWarm, 0.45 );
  vec3 coolShadow = mix( vec3( 0.66, 0.62, 0.74 ), clamp( uShadeCol * 1.45, vec3( 0.48, 0.50, 0.62 ), vec3( 0.78, 0.76, 0.86 ) ), 0.40 );
  // Skin/warm surfaces (SSS_K > 0) shift shadow toward warm apricot-coral instead of gray!
  vec3 warmShadow = vec3( 0.84, 0.64, 0.58 );
  vec3 shadeTint = mix( coolShadow, warmShadow, SSS_K );

  // Warm subsurface scatter band right along the light-to-shadow terminator (Pixar/Ghibli skin glow!)
  float termGlow = smoothstep( 0.24, 0.52, wrap ) * ( 1.0 - smoothstep( 0.52, 0.82, wrap ) );
  vec3 sss = vec3( 1.0, 0.48, 0.32 ) * termGlow * ( 0.08 + 0.22 * SSS_K );

  // Gentle top-down sculptural sky-to-bounce gradient so forms feel soft & volumetric
  float vertSculpt = mix( 0.90, 1.06, clamp( upDot * 0.5 + 0.5, 0.0, 1.0 ) );

  // Crisp satin highlight ONLY on metallic/glossy accents (brass glasses, bells, sneakers: SPEC_K > 0.15)
  vec3 specLight = vec3( 0.0 );
  if ( SPEC_K > 0.05 ) {
    vec3 hVec = normalize( keyDir + geometryViewDir );
    float sp = pow( max( dot( geometryNormal, hVec ), 0.0 ), SPEC_POW );
    float spStep = smoothstep( 0.35, 0.72, sp ) * 0.6 + sp * 0.4;
    specLight = uRimCol * SPEC_K * spStep * 0.45;
  }

  // Velvety warm Fresnel silhouette rim light separating characters cleanly from any backdrop
  float fresnel = pow( 1.0 - facing, 2.7 );
  float rimMask = 0.42 + 0.58 * smoothstep( -0.25, 0.75, ndl );
  vec3 rim = mix( vec3( 1.0, 0.93, 0.76 ), uRimCol, 0.5 ) * ( 0.28 + 0.16 * SSS_K ) * fresnel * rimMask;

  // Local warm lamps contribute soft gentle bounce without blowing out faces
  vec3 ptLight = vec3( 0.0 );
  #if NUM_POINT_LIGHTS > 0
  {
    IncidentLight pl;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], geometryPosition, pl );
      if ( pl.visible ) {
        float pw = clamp( dot( geometryNormal, pl.direction ) * 0.5 + 0.5, 0.0, 1.0 );
        ptLight += pl.color * pw * 0.24;
      }
    }
    #pragma unroll_loop_end
    ptLight = ptLight / ( vec3( 1.0 ) + ptLight * 1.4 );
  }
  #endif

  vec3 shaded = alb * ( mix( shadeTint, litCol, litBand ) * vertSculpt + sss + ptLight ) + rim + specLight;
  reflectedLight.directDiffuse = shaded;
  reflectedLight.indirectDiffuse = vec3( 0.0 );
  reflectedLight.directSpecular = vec3( 0.0 );
  reflectedLight.indirectSpecular = vec3( 0.0 );
}
#endif
`;

const CLAY_MAT_CACHE = new Map<string, THREE.MeshPhongMaterial>();
/** Cached warm illustrated matte-clay / gouache character material (zero dead-gray indoor washout or PVC plastic glare). */
export function clayMat(
  color: string,
  opts: { specK?: number; specPow?: number; emissive?: string; liftK?: number; sssK?: number } = {},
): THREE.MeshPhongMaterial {
  const specK = opts.specK ?? 0.0;
  const specPow = opts.specPow ?? 18;
  const sssK = opts.sssK ?? 0.22;
  const key = `char18|${color}|${specK.toFixed(2)}|${specPow.toFixed(0)}|${sssK.toFixed(2)}|${opts.emissive ?? ""}`;
  let m = CLAY_MAT_CACHE.get(key);
  if (!m) {
    m = new THREE.MeshPhongMaterial({
      color,
      shininess: specPow,
      ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: 0.4 } : {}),
    });
    m.onBeforeCompile = (sh: any) => {
      Object.assign(sh.uniforms, TONE);
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          DECL +
            `\n#define SPEC_K ${specK.toFixed(3)}` +
            `\n#define SPEC_POW ${specPow.toFixed(1)}` +
            `\n#define SSS_K ${sssK.toFixed(3)}`,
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
          `#if NUM_DIR_LIGHTS == 0\n#include <lights_fragment_end>\n#else\n${CHAR_TOON}\n#endif`,
        );
    };
    m.customProgramCacheKey = () => `charToon18_${specK.toFixed(2)}_${specPow.toFixed(0)}_${sssK.toFixed(2)}`;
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
