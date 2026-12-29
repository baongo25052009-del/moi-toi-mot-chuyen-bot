// VillageV55 Remotion Composition ("Chú Trâu Biết Đòi Nợ Ở Làng Mùa Gặt")
// Built directly on mromidev/claude-animated-shorts (MIT) Bridge.tsx + our repo's PostChain (InkPass + optical DOF).
// Zero burned-in tiny captions here — subtitles are burned cleanly via tools/chia_phu_de.py (88px @ y=1340)!
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { PostChain } from "../location3d/PostChain";
import { noInkFallback } from "../location3d/ink";
import { VillageWorld } from "./world";
import { TOTAL, shotAt, dofForShot } from "./story";

export const VILLAGE_V55_FRAMES = TOTAL;

const VillageInner: React.FC = () => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new VillageWorld(), []);
  const shot = shotAt(f);
  const cam = camera as THREE.PerspectiveCamera;
  const target = world.update(shot.id, f, cam, scene);
  noInkFallback(world.root);

  const focusDist = Math.max(0.6, cam.position.distanceTo(target));
  const dof = dofForShot(shot.id);

  return (
    <>
      <primitive object={world.root} dispose={null} />
      <PostChain
        cinema={{
          dofStrength: dof.dofStrength,
          focusDepth: focusDist,
          focusRange: dof.focusRange,
          focusCenter: [0.5, 0.54],
          focusRadius: [0.34, 0.36],
        }}
      />
    </>
  );
};

export const VillageV55Short: React.FC = () => (
  <AbsoluteFill style={{ background: "#b8d0ec" }}>
    <ThreeCanvas
      width={1080}
      height={1920}
      shadows
      gl={{ antialias: true, stencil: false, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.0 }}
      camera={{ fov: 38, near: 0.15, far: 1200 }}
    >
      <VillageInner />
    </ThreeCanvas>
  </AbsoluteFill>
);
