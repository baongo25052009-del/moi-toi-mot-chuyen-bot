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

  // Studio vertical sculptural gradient + subtle ankle/floor AO so shoes sit physically on the 3D floor
  float footAo = smoothstep(0.0, 0.16, vUv.y);
  float vGrad = mix(1.0 - uBodyGrad, 1.0 + uGrad * 0.55, smoothstep(0.04, 0.74, vUv.y)) * mix(0.76, 1.0, footAo);
  // Directional side wrap matching the 3D sun/moon direction
  float sideBias = clamp(uSunDirV.x, -1.0, 1.0);
  float litSign = sideBias >= 0.0 ? 1.0 : -1.0;
  float sideT = smoothstep(0.14, 0.86, mix(vUv.x, 1.0 - vUv.x, step(0.0, sideBias)));
  vec3 sideCol = mix(uSideTint, vec3(1.0), sideT);

  // Rich illumination wrap from up to 8 real scene PointLights (lamps, neon, campfires, fireplaces)
  vec3 lampBoost = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uLampCount) break;
    float d = distance(vWorldPos, uLampPos[i]);
    float rad = max(uLampDist[i], 0.01);
    float att = pow(clamp(1.0 - d / rad, 0.0, 1.0), 1.4);
    lampBoost += uLampCol[i] * att * 0.44;
  }

  vec3 litFactor = uCharTint * sideCol * vGrad * mix(uCharShade, 1.0, 0.52) + lampBoost;
  // Cap main fill cleanly below bloom threshold so faces stay ultra-sharp
  litFactor = min(litFactor, vec3(1.02));
  // Softly harmonize ink lines with the 3D scene's shadow color so characters feel embedded rather than pasted
  vec3 inkIntegrated = mix(col, uSideTint * 0.12 + vec3(0.03, 0.025, 0.045), 0.34);
  vec3 shaded = mix(inkIntegrated, col * litFactor, inkMask);

  // True silhouette-edge directional rim light — strictly masked to painted interior fills
  // (never bleeds over plum-black ink outlines or semi-transparent edge pixels -> zero halo!)
  float aToward = texture2D(map, clamp(vUv + vec2(litSign * 0.0068, 0.0045), 0.0, 1.0)).a;
  float aUp = texture2D(map, clamp(vUv + vec2(0.0, 0.0068), 0.0, 1.0)).a;
  float solidFill = inkMask * smoothstep(0.76, 0.96, tex.a);
  float edgeRim = clamp((1.0 - smoothstep(0.28, 0.78, aToward)) * 0.80 + (1.0 - smoothstep(0.28, 0.78, aUp)) * 0.38, 0.0, 1.0) * solidFill;
  float topGlow = smoothstep(0.50, 0.92, vUv.y) * solidFill;
  shaded += uCharRimCol * uCharRimStr * (edgeRim * 0.54 * smoothstep(0.14, 0.45, vUv.y) + 0.08 * topGlow);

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
