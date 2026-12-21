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
  float vGrad = mix(1.0 - uBodyGrad * 0.92, 1.0 + uGrad * 0.60, smoothstep(0.05, 0.78, vUv.y)) * mix(0.80, 1.0, footAo);
  // Smooth directional hemisphere wrap matching the 3D sun/moon direction
  float sideBias = clamp(uSunDirV.x, -1.0, 1.0);
  float litSign = sideBias >= 0.0 ? 1.0 : -1.0;
  float sideT = smoothstep(0.12, 0.88, mix(vUv.x, 1.0 - vUv.x, step(0.0, sideBias)));
  vec3 sideCol = mix(uSideTint, vec3(1.02, 1.01, 0.99), sideT);

  // Rich illumination wrap from up to 8 real scene PointLights (streetlamps, neon, chandeliers, café pendants, fire)
  vec3 lampBoost = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uLampCount) break;
    float d = distance(vWorldPos, uLampPos[i]);
    float rad = max(uLampDist[i], 0.01);
    float att = pow(clamp(1.0 - d / rad, 0.0, 1.0), 1.35);
    lampBoost += uLampCol[i] * att * 0.48;
  }

  vec3 litFactor = uCharTint * sideCol * vGrad * mix(uCharShade, 1.0, 0.56) + lampBoost;
  // Cap main fill cleanly below bloom threshold so facial features stay ultra-sharp
  litFactor = min(litFactor, vec3(1.03));
  // Softly harmonize ink lines with scene shadow tone so characters feel genuinely inside the 3D space
  vec3 inkIntegrated = mix(col, uSideTint * 0.14 + vec3(0.035, 0.028, 0.052), 0.38);
  vec3 shaded = mix(inkIntegrated, col * litFactor, inkMask);

  // Delicate directional silhouette rim light strictly masked inside painted interior fills (zero outer halo!)
  float aToward = texture2D(map, clamp(vUv + vec2(litSign * 0.0052, 0.0038), 0.0, 1.0)).a;
  float aUp = texture2D(map, clamp(vUv + vec2(0.0, 0.0052), 0.0, 1.0)).a;
  float solidFill = inkMask * smoothstep(0.78, 0.96, tex.a);
  float edgeRim = clamp((1.0 - smoothstep(0.30, 0.80, aToward)) * 0.78 + (1.0 - smoothstep(0.30, 0.80, aUp)) * 0.36, 0.0, 1.0) * solidFill;
  float topGlow = smoothstep(0.55, 0.94, vUv.y) * solidFill;
  shaded += uCharRimCol * uCharRimStr * (edgeRim * 0.50 * smoothstep(0.14, 0.45, vUv.y) + 0.07 * topGlow);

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

export function createCardMaterial(map: THREE.Texture, opts: { unlit?: boolean; opacity?: number } = {}): THREE.ShaderMaterial {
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
