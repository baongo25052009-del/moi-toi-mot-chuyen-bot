// Masterpiece v8 Stylized Character & 2D-Prop Billboard Shading inside the 3D world.
// - Crisp bright bean faces (never muddy khaki at night or pitch-black when backlit).
// - True alpha-edge directional Fresnel rim highlight along the character's lit silhouette!
// - Warm/neon wrap from up to 8 real scene PointLights (streetlamps, campfires, fireplaces, neon signs).
// - Alpha-cutout depth occlusion + atmospheric fog parity with the 3D world.
import * as THREE from "three";
import { CHAR } from "./shade";

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG_LIT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D map;
uniform float uAlphaTest;
uniform float uOpacity;
uniform vec3 uCharTint;
uniform float uCharShade;
uniform float uGrad;
uniform float uBodyGrad;
uniform vec3 uSideTint;
uniform vec3 uCharRimCol;
uniform float uCharRimStr;
uniform float uSilhouette;
uniform vec3 uSunDirV;
uniform int uLampCount;
uniform vec3 uLampPos[8];
uniform vec3 uLampCol[8];
uniform float uLampDist[8];
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vec4 tex = texture2D(map, vUv);
  if (tex.a < uAlphaTest) discard;
  vec3 col = tex.rgb;

  // Keep ink outlines crisp & deep (luminance < 0.05) — shade painted fills & add edge rim
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float inkMask = smoothstep(0.02, 0.09, lum);

  // Studio vertical sculptural gradient + natural ankle/floor contact AO so shoes sit physically on the 3D floor
  float footAo = smoothstep(0.0, 0.14, vUv.y);
  float vGrad = mix(1.0 - uBodyGrad * 0.92, 1.0 + uGrad * 0.65, smoothstep(0.05, 0.78, vUv.y)) * mix(0.80, 1.0, footAo);
  // v29 Ricks Clips bent-normal dome shading: bends flat card normal into a soft 3D dome so sun & lamps shade characters volumetrically
  vec2 domeQ = (vUv - vec2(0.5, 0.56)) * vec2(1.85, 1.35);
  vec3 domeN = normalize(vec3(domeQ.x * 0.62, domeQ.y * 0.34, 1.0));
  vec3 keyDir = normalize(vec3(clamp(uSunDirV.x, -1.0, 1.0), clamp(uSunDirV.y * 0.45 + 0.35, -0.5, 0.9), 0.78));
  float domeLit = clamp(dot(domeN, keyDir) * 0.5 + 0.5, 0.0, 1.0);
  float sideBias = clamp(uSunDirV.x, -1.0, 1.0);
  float litSign = sideBias >= 0.0 ? 1.0 : -1.0;
  float sideT = smoothstep(0.18, 0.86, domeLit);
  vec3 sideCol = mix(uSideTint, vec3(1.03, 1.015, 0.99), sideT);

  // Rich directional illumination wrap from up to 8 real scene PointLights (Hoi An lanterns, villa sconces, neon, fire)
  vec3 lampBoost = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uLampCount) break;
    vec3 toLamp = uLampPos[i] - vWorldPos;
    float d = length(toLamp);
    float rad = max(uLampDist[i], 0.01);
    float att = pow(clamp(1.0 - d / rad, 0.0, 1.0), 1.18);
    vec3 lDir = toLamp / max(d, 0.001);
    float wrapN = clamp(dot(domeN, vec3(lDir.x, lDir.y, max(0.35, abs(lDir.z)))) * 0.58 + 0.42, 0.25, 1.0);
    lampBoost += uLampCol[i] * att * wrapN * 0.85;
  }
  lampBoost = lampBoost / (vec3(1.0) + lampBoost * 0.85);

  vec3 litFactor = uCharTint * sideCol * vGrad * mix(uCharShade, 1.0, 0.58) + lampBoost * 0.46;
  // Cap main fill cleanly below bloom threshold so facial features stay ultra-sharp & luminous
  litFactor = min(litFactor, vec3(1.08));
  // Harmonize ink lines with warm plum/scene shadow tone so characters feel genuinely inside the 3D space
  vec3 inkIntegrated = mix(col, uSideTint * 0.14 + vec3(0.042, 0.028, 0.056), 0.36);
  vec3 shaded = mix(inkIntegrated, col * litFactor, inkMask);

  // Delicate directional silhouette rim light strictly masked inside painted interior fills (zero outer halo!)
  float aToward = texture2D(map, clamp(vUv + vec2(litSign * 0.0056, 0.0040), 0.0, 1.0)).a;
  float aUp = texture2D(map, clamp(vUv + vec2(0.0, 0.0056), 0.0, 1.0)).a;
  float solidFill = inkMask * smoothstep(0.76, 0.96, tex.a);
  float edgeRim = clamp((1.0 - smoothstep(0.30, 0.80, aToward)) * 0.82 + (1.0 - smoothstep(0.30, 0.80, aUp)) * 0.44, 0.0, 1.0) * solidFill;
  float topGlow = smoothstep(0.55, 0.94, vUv.y) * solidFill;
  vec3 effRimCol = mix(uCharRimCol, max(uCharRimCol, lampBoost * 1.25), clamp(length(lampBoost) * 0.7, 0.0, 0.65));
  shaded += effRimCol * uCharRimStr * (edgeRim * 0.64 * smoothstep(0.14, 0.45, vUv.y) + 0.09 * topGlow);

  // v52 Cinema silhouette mode: eerie dark indigo-charcoal figure backlit by warm streetlamp/umbrella rim
  if (uSilhouette > 0.001) {
    float silEdge = clamp((1.0 - smoothstep(0.25, 0.78, aUp)) * 0.95 + edgeRim * 0.85, 0.0, 1.0) * smoothstep(0.72, 0.95, tex.a);
    vec3 silBody = mix(vec3(0.010, 0.012, 0.022), vec3(0.028, 0.028, 0.044), smoothstep(0.18, 0.92, vUv.y));
    // Barely-there facial contour so the mystery reads cleanly without turning pale-grey
    silBody = mix(silBody, col * 0.045, inkMask * 0.45);
    vec3 silCol = silBody + vec3(1.0, 0.68, 0.30) * silEdge * 0.56;
    shaded = mix(shaded, silCol, clamp(uSilhouette, 0.0, 1.0));
  }

  gl_FragColor = vec4(shaded, tex.a * uOpacity);

  // Gentle atmospheric fog (52% strength so hero faces stay crisp & vibrant even in wide shots)
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * 0.52);
  #endif
  #include <colorspace_fragment>
}
`;

// Crisp unlit shader for readable world signs ("BẾN XE", road signs) so side lighting never darkens lettering
const FRAG_SIGN = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D map;
uniform float uAlphaTest;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec4 tex = texture2D(map, vUv);
  if (tex.a < uAlphaTest) discard;
  vec3 col = min(tex.rgb * 0.95, vec3(0.97));
  gl_FragColor = vec4(col, tex.a * uOpacity);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * 0.42);
  #endif
  #include <colorspace_fragment>
}
`;

export function createCardMaterial(map: THREE.Texture, opts: { unlit?: boolean; opacity?: number; silhouette?: number } = {}): THREE.ShaderMaterial {
  const opacity = opts.opacity ?? 1;
  if (opts.unlit) {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsLib.fog,
        map: { value: map },
        uAlphaTest: { value: 0.45 },
        uOpacity: { value: opacity },
      },
      vertexShader: VERT,
      fragmentShader: FRAG_SIGN,
      side: THREE.DoubleSide,
      transparent: opacity < 0.999,
      depthWrite: true,
      fog: true,
    });
  }
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsLib.fog,
      ...CHAR,
      map: { value: map },
      uAlphaTest: { value: 0.45 },
      uOpacity: { value: opacity },
      uSilhouette: { value: opts.silhouette ?? 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG_LIT,
    side: THREE.DoubleSide,
    transparent: opacity < 0.999,
    depthWrite: true,
    fog: true,
  });
}

export function createCardDepthMaterial(map: THREE.Texture): THREE.MeshDepthMaterial {
  return new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
}
