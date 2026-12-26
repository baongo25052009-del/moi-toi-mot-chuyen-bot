// GFX-E: light Bloom (UnrealBloomPass) for the 3D world only.
// Characters are 2D SVG overlays OUTSIDE the canvas, so they never bloom;
// the bloom targets exactly the light sources in the world: lamps, the BẾN XE
// sign, the moon disc, window glow. Full-scene pass with a HIGH luminance
// threshold (selective-by-threshold, no extra layer/render pass needed).
// Params (night scene, gentle — must not blow out): strength 0.35, radius 0.4,
// threshold 0.85, bloom internal resolution = half the frame.
// Chain: RenderPass -> UnrealBloomPass -> OutputPass (OutputPass applies the
// renderer's NeutralToneMapping + sRGB, same as variant D's direct render).
// Cost note: RenderPass at full res + 5 mip blur levels (2 directions each) +
// composite, on top of the normal scene render. The composer's render target
// keeps samples: 4 so MSAA parity with variant D (canvas antialias: true) holds.
// R3F takeover: useFrame with priority 1 disables R3F's automatic gl.render;
// Remotion's advance() runs this instead, so the composer output is what lands
// in the still. Mount ONLY in the main canvas, never in the near-layer canvas,
// and never when qa is matte/lights (mask renders must stay ungraded).
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

export const BLOOM_PARAMS = { strength: 0.24, radius: 0.42, threshold: 1.24 } as const;

export const Bloom: React.FC = () => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const composer = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(size.width * gl.getPixelRatio(), size.height * gl.getPixelRatio(), {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    const c = new EffectComposer(gl, rt);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(
      new UnrealBloomPass(
        new THREE.Vector2(size.width / 2, size.height / 2),
        BLOOM_PARAMS.strength,
        BLOOM_PARAMS.radius,
        BLOOM_PARAMS.threshold,
      ),
    );
    c.addPass(new OutputPass());
    return c;
    // Composer is built once per gl/scene/camera; size changes go through setSize below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);
  useEffect(() => {
    composer.setSize(size.width, size.height);
  }, [composer, size]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame(() => {
    composer.render();
  }, 1);
  return null;
};
