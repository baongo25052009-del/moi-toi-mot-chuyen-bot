// Stylized 2D-in-3D Billboard pipeline for BOTH characters and flat 2D props/signs.
// Renders SVG drawings cleanly to high-DPI CanvasTextures, shades them inside the 3D scene
// via cardshade.ts (so white faces stay bright & crisp, catch warm lamp light, share fog,
// and sit at true 3D depth with alpha-cutout depth occlusion — no InkPass bleeding over faces).
//
// Remotion multi-frame synchronization:
// 1. CharTextureBaker acquires a Remotion delayRender() handle SYNCHRONOUSLY during render
//    whenever `frame` changes (preventing Remotion from snapshotting before passive useEffect runs).
// 2. SVG cards are baked into persistent per-key CanvasTextures (no shader recompilation per frame).
// 3. Billboards releases the delayRender() handle from a priority-2 R3F useFrame AFTER PostChain
//    (priority 1) has actually rendered the newly baked textures into the WebGL framebuffer.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { continueRender, delayRender } from "remotion";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { NOINK } from "./ink";
import { createCardDepthMaterial, createCardMaterial } from "./cardshade";

export const VB_TOP = 500;
export const VB_BOTTOM = 28;
export const VB_W = 440;
const M_PER_UNIT = 1.7 / 362;
const VIEW_DPR = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
const PX_CHAR = VIEW_DPR < 0.8 ? 2.65 : 2.85; // v38 ultra-sharp supersampled character textures (razor sharp at 1080p!)
const PX_SIGN = 2.85; // Static unlit signs are SVG-cached and baked once per shot
const pxFor = (c: BakedCard) => (c.unlit ? PX_SIGN : PX_CHAR);

export type BakedCard = {
  key: string;
  foot: [number, number, number];
  node: React.ReactNode;
  scale: number; // actor/prop world scale; 1 = 362 units = 1.7 m
  opacity?: number;
  silhouette?: number;
  rotateDeg?: number; // extra card roll in screen plane (e.g. prop.rotate or tumble)
  unlit?: boolean; // true for lettered signs ("BẾN XE") so text stays razor sharp
  vbTop?: number;
  vbBottom?: number;
  vbW?: number;
};
export type BakedChar = BakedCard;

export type BakedTexState = {
  frame: number;
  map: Map<string, THREE.CanvasTexture>;
};

export const bakeKey = (c: BakedCard, frame: number) => `${c.key}@f${frame}`;

type CachedSurface = {
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  w: number;
  h: number;
  lastSvg: string;
};

// DOM side: renders hidden SVGs and bakes crisp CanvasTextures.
// Acquires delayRender synchronously during render on every frame transition, and releases it
// only after Billboards' priority-2 useFrame confirms PostChain has drawn the baked frame.
export const CharTextureBaker: React.FC<{
  chars: BakedCard[];
  frame: number;
  onBaked: (state: BakedTexState) => void;
  onFrameRenderedRef: React.MutableRefObject<(renderedFrame: number) => void>;
}> = ({ chars, frame, onBaked, onFrameRenderedRef }) => {
  const refs = useRef(new Map<string, SVGSVGElement | null>());
  const charsRef = useRef(chars);
  const surfaceCacheRef = useRef(new Map<string, CachedSurface>());
  const lockRef = useRef<{ frame: number; handle: number } | null>(null);
  charsRef.current = chars;

  // CRITICAL: acquire delayRender synchronously during render BEFORE commit so Remotion
  // renderMedia never snapshots a frame before textures are baked and painted by PostChain.
  if (lockRef.current?.frame !== frame) {
    if (lockRef.current) {
      continueRender(lockRef.current.handle);
      lockRef.current = null;
    }
    lockRef.current = { frame, handle: delayRender(`billboard-bake-f${frame}`) };
  }

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const releaseForFrame = (targetFrame: number) => {
    if (lockRef.current && lockRef.current.frame === targetFrame) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const h = lockRef.current.handle;
      lockRef.current = null;
      continueRender(h);
    }
  };
  onFrameRenderedRef.current = releaseForFrame;

  // Cleanup any leaked handle + cached GPU textures when the shot unmounts
  useEffect(() => {
    const cache = surfaceCacheRef.current;
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (lockRef.current) {
        continueRender(lockRef.current.handle);
        lockRef.current = null;
      }
      for (const s of cache.values()) s.tex.dispose();
      cache.clear();
    };
  }, []);

  useLayoutEffect(() => {
    let cancelled = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    const timer = setTimeout(() => {
      if (cancelled) return;
      console.warn(`[Billboard] bake/paint timeout after 45s on frame ${frame}, releasing`);
      releaseForFrame(frame);
    }, 45000);
    timerRef.current = timer;

    const cache = surfaceCacheRef.current;
    const jobs = charsRef.current.map(
      (c) =>
        new Promise<[string, THREE.CanvasTexture | null]>((resolve) => {
          const svg = refs.current.get(c.key);
          if (!svg) return resolve([c.key, null]);
          const px = pxFor(c);
          const vbW = c.vbW ?? VB_W;
          const vbTop = c.vbTop ?? VB_TOP;
          const vbBottom = c.vbBottom ?? VB_BOTTOM;
          const targetW = Math.round(vbW * px);
          const targetH = Math.round((vbTop + vbBottom) * px);
          let str: string;
          try {
            str = new XMLSerializer().serializeToString(svg);
          } catch (e) {
            console.warn("[Billboard] serialize failed", c.key, e);
            return resolve([c.key, null]);
          }
          const existing = cache.get(c.key);
          if (existing && existing.w === targetW && existing.h === targetH && existing.lastSvg === str) {
            return resolve([c.key, existing.tex]);
          }
          const img = new Image();
          const blobUrl = URL.createObjectURL(new Blob([str], { type: "image/svg+xml;charset=utf-8" }));
          img.onload = () => {
            URL.revokeObjectURL(blobUrl);
            if (cancelled) return resolve([c.key, null]);
            let surface = cache.get(c.key);
            if (!surface || surface.w !== targetW || surface.h !== targetH) {
              if (surface) surface.tex.dispose();
              const cv = document.createElement("canvas");
              cv.width = targetW;
              cv.height = targetH;
              const tex = new THREE.CanvasTexture(cv);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = 1; // camera-facing billboard is always perpendicular to view ray
              const useMips = Boolean(c.unlit); // signs are static & cached; animated characters skip per-frame CPU mipmap rebuilds
              tex.minFilter = useMips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
              tex.magFilter = THREE.LinearFilter;
              tex.generateMipmaps = useMips;
              surface = { canvas: cv, tex, w: targetW, h: targetH, lastSvg: "" };
              cache.set(c.key, surface);
            }
            const g = surface.canvas.getContext("2d")!;
            g.clearRect(0, 0, targetW, targetH);
            g.drawImage(img, 0, 0, targetW, targetH);
            surface.lastSvg = str;
            surface.tex.needsUpdate = true;
            resolve([c.key, surface.tex]);
          };
          img.onerror = (e) => {
            URL.revokeObjectURL(blobUrl);
            console.warn("[Billboard] image load failed", c.key, e);
            resolve([c.key, null]);
          };
          img.src = blobUrl;
        }),
    );

    Promise.all(jobs).then((pairs) => {
      if (cancelled) return;
      const m = new Map<string, THREE.CanvasTexture>();
      for (const [k, t] of pairs) if (t) m.set(k, t);
      onBaked({ frame, map: m });
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, onBaked]);

  return (
    <div
      style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, overflow: "hidden", opacity: 0, pointerEvents: "none" }}
      aria-hidden
    >
      {chars.map((c) => {
        const px = pxFor(c);
        const vbW = c.vbW ?? VB_W;
        const vbTop = c.vbTop ?? VB_TOP;
        const vbBottom = c.vbBottom ?? VB_BOTTOM;
        return (
          <svg
            key={c.key}
            ref={(el) => {
              refs.current.set(c.key, el);
            }}
            xmlns="http://www.w3.org/2000/svg"
            width={Math.round(vbW * px)}
            height={Math.round((vbTop + vbBottom) * px)}
            viewBox={`-${vbW / 2} -${vbTop} ${vbW} ${vbTop + vbBottom}`}
          >
            {c.node}
          </svg>
        );
      })}
    </div>
  );
};

const CardMesh: React.FC<{ card: BakedCard; tex?: THREE.CanvasTexture; yaw: number }> = ({ card, tex, yaw }) => {
  const vbW = card.vbW ?? VB_W;
  const vbTop = card.vbTop ?? VB_TOP;
  const vbBottom = card.vbBottom ?? VB_BOTTOM;
  const w = vbW * M_PER_UNIT * card.scale;
  const h = (vbTop + vbBottom) * M_PER_UNIT * card.scale;
  const cy = card.foot[1] + ((vbTop - vbBottom) / 2) * M_PER_UNIT * card.scale;
  const roll = -((card.rotateDeg ?? 0) * Math.PI) / 180;
  const opacity = card.opacity ?? 1;
  const silhouette = card.silhouette ?? 0;

  // Create persistent ShaderMaterial per (tex instance, unlit mode) so shaders aren't recompiled every frame
  const { mat, depthMat } = useMemo(() => {
    if (!tex) return { mat: null, depthMat: null };
    return {
      mat: createCardMaterial(tex, { unlit: card.unlit, opacity, silhouette }),
      depthMat: createCardDepthMaterial(tex),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex, card.unlit]);

  useLayoutEffect(() => {
    if (!mat) return;
    mat.uniforms.uOpacity.value = opacity;
    if (mat.uniforms.uSilhouette) mat.uniforms.uSilhouette.value = silhouette;
    const wantTransparent = opacity < 0.999;
    if (mat.transparent !== wantTransparent) {
      mat.transparent = wantTransparent;
      mat.needsUpdate = true;
    }
  }, [mat, opacity, silhouette]);

  useEffect(() => {
    return () => {
      mat?.dispose();
      depthMat?.dispose();
    };
  }, [mat, depthMat]);

  if (!tex || !mat || !depthMat) return null;

  return (
    <mesh
      position={[card.foot[0], cy, card.foot[2]]}
      rotation={[0, yaw, roll]}
      material={mat}
      customDepthMaterial={depthMat}
      ref={(m) => {
        if (m) m.layers.set(NOINK);
      }}
    >
      <planeGeometry args={[w, h]} />
    </mesh>
  );
};

export const Billboards: React.FC<{
  chars: BakedCard[];
  texState: BakedTexState;
  frame: number;
  onFrameRenderedRef: React.MutableRefObject<(renderedFrame: number) => void>;
}> = ({ chars, texState, frame, onFrameRenderedRef }) => {
  const camera = useThree((s) => s.camera);
  const advance = useThree((s) => s.advance);
  const reportedFrameRef = useRef(-1);

  useEffect(() => {
    camera.layers.enable(NOINK);
  }, [camera]);

  // @remotion/three runs ThreeCanvas in frameloop="never" mode during renderMedia, calling
  // advance() once before our async SVG-to-CanvasTexture bake finishes. Once texState.frame
  // matches `frame` and CardMesh has committed the updated textures/transforms, we invoke
  // advance() to run PostChain's composer.render() with the exact current-frame characters,
  // then immediately release CharTextureBaker's delayRender handle.
  useLayoutEffect(() => {
    if (texState.frame === frame && reportedFrameRef.current !== frame) {
      reportedFrameRef.current = frame;
      advance(performance.now());
      onFrameRenderedRef.current(frame);
    }
  }, [texState, frame, advance, onFrameRenderedRef]);

  return (
    <group>
      {chars.map((c) => {
        const tex = texState.map.get(c.key);
        const yaw = Math.atan2(camera.position.x - c.foot[0], camera.position.z - c.foot[2]);
        return <CardMesh key={c.key} card={c} tex={tex} yaw={yaw} />;
      })}
    </group>
  );
};
