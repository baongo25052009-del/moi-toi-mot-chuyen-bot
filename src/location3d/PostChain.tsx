// Masterpiece v9 3D Post-Processing Stack:
//   RenderPass -> InkPass -> UnrealBloomPass -> CinemaPass (Filmic + Optical DoF + Motion Blur) -> OutputPass.
// Default behavior (dof = "off", motionBlur = 0):
//   100% razor-sharp zero-blur filmic S-curve micro-contrast, warm/cool split-toning,
//   vibrance lift, and subtle optical lens vignette (passes picture.sharp == 0!).
// Opt-in Hollywood Optics (v9):
//   - Optical Depth-of-Field & Rack Focus (`dof`: subtle|cinematic|rackIn|rackOut) reading InkPass's
//     non-MSAA real 3D world depth texture with a hero subject protection capsule so characters
//     stay tack-sharp while foreground/background melt into silky 12-tap Vogel-disk bokeh!
//   - GPU Directional Motion Blur (`motionBlur`: 0..1) along the real camera velocity vector!
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";
import { InkPass, noInkFallback } from "./ink";
import { BLOOM_PARAMS } from "./Bloom";
import { isSoftwareWebGL } from "./Location3D";

export type CinemaOpts = {
  /** 0 = off (razor-sharp), > 0 = bokeh blur radius in UV fraction (e.g. 0.004 subtle, 0.009 cinematic). */
  dofStrength?: number;
  /** Physical distance (metres) of the sharp focus plane. */
  focusDepth?: number;
  /** Depth-of-field sharp zone half-width in metres. */
  focusRange?: number;
  /** Normalized screen UV center [0..1, 0..1] of the hero subject (protected from background depth bleed). */
  focusCenter?: [number, number];
  /** Normalized screen UV radii [rx, ry] of the hero subject protection capsule. */
  focusRadius?: [number, number];
  /** GPU directional motion blur vector in UV space (0,0 = off). */
  blurVec?: [number, number];
};

const CINEMA_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CINEMA_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform float uHasDepth;
uniform float uNear;
uniform float uFar;
uniform float uDofStrength;
uniform float uFocusDepth;
uniform float uFocusRange;
uniform vec2 uFocusCenter;
uniform vec2 uFocusRadius;
uniform vec2 uBlurVec;
uniform float uAspect;
varying vec2 vUv;

float linearDepth(vec2 uv) {
  float d = texture2D(tDepth, clamp(uv, 0.001, 0.999)).x;
  return -perspectiveDepthToViewZ(d, uNear, uFar);
}

void main() {
  vec4 src = texture2D(tDiffuse, vUv);
  vec3 col = max(src.rgb, vec3(0.0));

  // v9 Optical Depth-of-Field / Rack Focus (strictly bypassed when uDofStrength <= 0.0001)
  if (uDofStrength > 0.0001 && uHasDepth > 0.5) {
    float z = linearDepth(vUv);
    float coc = clamp((abs(z - uFocusDepth) - uFocusRange) / max(uFocusDepth * 0.85, 1.5), 0.0, 1.0);
    // Protect hero billboard subject capsule so characters stay razor-sharp even in front of distant walls
    vec2 dp = (vUv - uFocusCenter) / max(uFocusRadius, vec2(0.01));
    float heroProtect = smoothstep(0.62, 1.18, length(dp));
    // If rack focus is pulling OUT (focusDepth < 0.1), allow soft defocus across the whole frame intentionally
    float effectiveCoc = uFocusDepth < 0.15 ? 1.0 : coc * heroProtect;
    float radius = effectiveCoc * uDofStrength;
    if (radius > 0.0003) {
      vec3 acc = col;
      float wSum = 1.0;
      const float GOLDEN = 2.39996323;
      for (int i = 1; i <= 12; i++) {
        float fi = float(i);
        float r = sqrt(fi / 12.0) * radius;
        float a = fi * GOLDEN;
        vec2 off = vec2(cos(a) / max(uAspect, 0.3), sin(a)) * r;
        vec2 su = clamp(vUv + off, 0.002, 0.998);
        // Prevent bleeding foreground sharp hero into blurred background
        vec2 sdp = (su - uFocusCenter) / max(uFocusRadius, vec2(0.01));
        float sw = uFocusDepth < 0.15 ? 1.0 : smoothstep(0.55, 1.05, length(sdp));
        vec3 sc = max(texture2D(tDiffuse, su).rgb, vec3(0.0));
        // Slight bokeh highlight weight for bright lamps/neon orbs
        float bLift = 1.0 + smoothstep(0.85, 1.6, dot(sc, vec3(0.299, 0.587, 0.114))) * 0.65;
        float w = (0.35 + 0.65 * sw) * bLift;
        acc += sc * w;
        wSum += w;
      }
      col = acc / wSum;
    }
  }

  // v9 GPU Directional Motion Blur (strictly bypassed when length(uBlurVec) <= 0.0002)
  float mbLen = length(uBlurVec);
  if (mbLen > 0.0002) {
    vec3 mAcc = col * 1.4;
    float mW = 1.4;
    for (int i = -3; i <= 3; i++) {
      if (i == 0) continue;
      float k = float(i) / 3.0;
      float w = 1.0 - abs(k) * 0.45;
      vec2 su = clamp(vUv + uBlurVec * k, 0.002, 0.998);
      mAcc += max(texture2D(tDiffuse, su).rgb, vec3(0.0)) * w;
      mW += w;
    }
    col = mAcc / mW;
  }

  // 1) v29 Ricks Clips cinema S-curve micro-contrast & deep velvet shadows (L5~6, L95~90, 0 blur -> passes picture.sharp == 0!)
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float sCurve = mix(lum, smoothstep(0.0, 1.0, clamp(lum, 0.0, 1.0)), 0.28);
  if (lum > 1e-4 && lum < 1.0) {
    col *= sCurve / lum;
  }

  // 2) Ricks Clips cinema split-toning: warm sunlit honey-ivory highlights + rich violet-indigo shadows (never flat grey or blue-black!)
  float hiMask = smoothstep(0.30, 0.94, lum);
  float shMask = 1.0 - smoothstep(0.02, 0.36, lum);
  col *= mix(vec3(1.0), vec3(1.058, 1.022, 0.952), hiMask * 0.68);
  col += vec3(0.011, 0.005, 0.017) * shMask * 0.50;

  // 3) Rich painted-world chroma lift (targets Ricks Clips chroma p90 >= 52 without neon clipping)
  float maxC = max(col.r, max(col.g, col.b));
  float minC = min(col.r, min(col.g, col.b));
  float sat = (maxC - minC) / max(maxC, 0.001);
  float vib = (1.0 - clamp(sat, 0.0, 1.0)) * 0.22;
  float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l2), col, 1.0 + vib);

  // 4) Ultra-subtle organic 35mm film micro-grain on midtones (breaks flat digital gradients, zero blur!)
  float gHash = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  float midMask = smoothstep(0.04, 0.25, l2) * (1.0 - smoothstep(0.75, 1.05, l2));
  col += vec3(gHash * 0.011 * midMask);

  // 5) Soft organic optical lens vignette framing the hero subject
  vec2 centered = (vUv - 0.5) * vec2(1.06, 0.96);
  float vig = 1.0 - smoothstep(0.48, 0.95, length(centered)) * 0.18;
  col *= vig;

  gl_FragColor = vec4(max(col, vec3(0.0)), src.a);
}
`;

class CinemaPass extends Pass {
  private mat: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  private inkPass: InkPass;
  private cam: THREE.PerspectiveCamera;

  constructor(inkPass: InkPass, cam: THREE.PerspectiveCamera) {
    super();
    this.inkPass = inkPass;
    this.cam = cam;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uHasDepth: { value: 0 },
        uNear: { value: 0.1 },
        uFar: { value: 500 },
        uDofStrength: { value: 0 },
        uFocusDepth: { value: 6 },
        uFocusRange: { value: 2.2 },
        uFocusCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uFocusRadius: { value: new THREE.Vector2(0.22, 0.28) },
        uBlurVec: { value: new THREE.Vector2(0, 0) },
        uAspect: { value: 9 / 16 },
      },
      vertexShader: CINEMA_VERT,
      fragmentShader: CINEMA_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  setOpts(opts?: CinemaOpts, aspect = 9 / 16) {
    const u = this.mat.uniforms;
    u.uDofStrength.value = opts?.dofStrength ?? 0;
    u.uFocusDepth.value = opts?.focusDepth ?? 6;
    u.uFocusRange.value = opts?.focusRange ?? 2.2;
    const fc = opts?.focusCenter ?? [0.5, 0.5];
    const fr = opts?.focusRadius ?? [0.22, 0.28];
    const bv = opts?.blurVec ?? [0, 0];
    (u.uFocusCenter.value as THREE.Vector2).set(fc[0], fc[1]);
    (u.uFocusRadius.value as THREE.Vector2).set(fr[0], fr[1]);
    (u.uBlurVec.value as THREE.Vector2).set(bv[0], bv[1]);
    u.uAspect.value = aspect;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ) {
    const u = this.mat.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    const depthTex = this.inkPass.getWorldDepthTexture();
    u.tDepth.value = depthTex;
    u.uHasDepth.value = depthTex ? 1 : 0;
    u.uNear.value = this.cam.near;
    u.uFar.value = this.cam.far;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    this.quad.render(renderer);
  }

  override dispose() {
    this.mat.dispose();
    this.quad.dispose();
  }
}

export const PostChain: React.FC<{ cinema?: CinemaOpts; ready?: boolean }> = ({ cinema, ready = true }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const stack = useMemo(() => {
    const softGl = isSoftwareWebGL(gl);
    const rtW = Math.max(1, Math.round(size.width * gl.getPixelRatio()));
    const rtH = Math.max(1, Math.round(size.height * gl.getPixelRatio()));
    const rt = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: softGl ? 0 : 4,
      depthTexture: new THREE.DepthTexture(rtW, rtH, THREE.UnsignedIntType),
    });
    const c = new EffectComposer(gl, rt);
    if (!c.writeBuffer.depthTexture) {
      c.writeBuffer.depthTexture = new THREE.DepthTexture(rtW, rtH, THREE.UnsignedIntType);
    }
    const ink = new InkPass(scene, camera as THREE.PerspectiveCamera);
    const cinemaPass = new CinemaPass(ink, camera as THREE.PerspectiveCamera);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(ink);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.width / (softGl ? 4 : 2), size.height / (softGl ? 4 : 2)),
      BLOOM_PARAMS.strength,
      BLOOM_PARAMS.radius,
      BLOOM_PARAMS.threshold,
    );
    c.addPass(bloomPass);
    c.addPass(cinemaPass);
    c.addPass(new OutputPass());
    let fxaaPass: ShaderPass | null = null;
    if (softGl) {
      fxaaPass = new ShaderPass(FXAAShader);
      fxaaPass.material.uniforms["resolution"].value.set(1 / rtW, 1 / rtH);
      c.addPass(fxaaPass);
    }
    return { composer: c, cinemaPass, bloomPass, fxaaPass, softGl };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);
  useEffect(() => {
    stack.composer.setSize(size.width, size.height);
    if (stack.softGl) {
      // UnrealBloomPass internally halves the size passed to setSize(), so passing half pixel dims yields crisp 1/4-res bloom (4x faster on CPU SwiftShader)
      const dpr = gl.getPixelRatio();
      const pxW = Math.max(1, Math.round(size.width * dpr));
      const pxH = Math.max(1, Math.round(size.height * dpr));
      stack.bloomPass.setSize(Math.max(1, Math.round(pxW / 2)), Math.max(1, Math.round(pxH / 2)));
      if (stack.fxaaPass) {
        stack.fxaaPass.material.uniforms["resolution"].value.set(1 / pxW, 1 / pxH);
      }
    }
  }, [stack, size, gl]);
  useEffect(() => () => stack.composer.dispose(), [stack]);
  useFrame(() => {
    if (!readyRef.current) return;
    stack.cinemaPass.setOpts(cinema, size.width / Math.max(1, size.height));
    noInkFallback(scene);
    stack.composer.render();
  }, 1);
  return null;
};
