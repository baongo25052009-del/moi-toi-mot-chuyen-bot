import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate } from "remotion";
import type { Mix, ResolvedShot, Timeline } from "./schema";
import { Scene, PostFX } from "./scene/Scene";
import { KaraokeCaptions } from "./scene/KaraokeCaptions";
import { Scene3D } from "./location3d/Scene3D";
import { FONT } from "./font";
import { H, W, clamp, easeOut } from "./theme";

/** Default frames a cross-fade takes. Can be overridden per shot with `shot.transitionFrames`. */
export const TRANS = 6;

/** Transitions that show the shot underneath while the new one arrives. The others (fly, cut) replace the picture at once. */
const OVERLAPS = new Set(["dissolve", "zoom", "iris", "whip", "wipePass", "matchCut", "whipLeft", "whipRight", "whipUp"]);

const ShotWrap: React.FC<{ shot: ResolvedShot; first: boolean; flat: boolean; children: React.ReactNode }> = ({ shot, first, flat, children }) => {
  const f = useCurrentFrame();
  const { width: cw, height: ch } = useVideoConfig();
  const vw = cw || W, vh = ch || H;
  if (first) return <AbsoluteFill>{children}</AbsoluteFill>;
  const dur = shot.transitionFrames ?? TRANS;
  switch (shot.transition) {
    case "cut":
      return <AbsoluteFill>{children}</AbsoluteFill>;
    case "flash":
      return (
        <AbsoluteFill>
          {children}
          <AbsoluteFill style={{ backgroundColor: "#fff", opacity: clamp(1 - f / Math.max(4, dur)) }} />
        </AbsoluteFill>
      );
    case "iris": {
      const r = easeOut(clamp(f / Math.max(10, dur))) * Math.hypot(vw, vh) * 0.72;
      return (
        <AbsoluteFill style={{ clipPath: `circle(${r}px at ${vw / 2}px ${vh * 0.45}px)` }}>
          {children}
        </AbsoluteFill>
      );
    }
    case "fly":
    case "whip": {
      // In a 3D location the camera itself flies in (location3d/stage.ts). A flat 2D shot slides in instead.
      if (!flat) return <AbsoluteFill>{children}</AbsoluteFill>;
      const q = easeOut(clamp(f / Math.max(6, dur)));
      return <AbsoluteFill style={{ transform: `translateX(${Math.round((1 - q) * vw)}px)` }}>{children}</AbsoluteFill>;
    }
    case "whipLeft": {
      const q = easeOut(clamp(f / Math.max(5, dur)));
      return <AbsoluteFill style={{ transform: `translateX(${Math.round((1 - q) * vw)}px)` }}>{children}</AbsoluteFill>;
    }
    case "whipRight": {
      const q = easeOut(clamp(f / Math.max(5, dur)));
      return <AbsoluteFill style={{ transform: `translateX(${Math.round(-(1 - q) * vw)}px)` }}>{children}</AbsoluteFill>;
    }
    case "whipUp": {
      const q = easeOut(clamp(f / Math.max(5, dur)));
      return <AbsoluteFill style={{ transform: `translateY(${Math.round((1 - q) * vh)}px)` }}>{children}</AbsoluteFill>;
    }
    case "wipePass": {
      // Hollywood foreground object pass-by wipe: a dark silhouetted pillar sweeps cleanly across the frame revealing the new scene
      const d = Math.max(8, dur);
      const q = easeOut(clamp(f / d));
      const edgePx = Math.round(q * (vw + 280));
      const barLeft = edgePx - 280;
      const showBar = f < d;
      return (
        <AbsoluteFill>
          <AbsoluteFill style={{ clipPath: `inset(0px ${Math.max(0, vw - edgePx)}px 0px 0px)` }}>
            {children}
          </AbsoluteFill>
          {showBar && (
            <div
              style={{
                position: "absolute",
                top: -20,
                bottom: -20,
                left: barLeft,
                width: 280,
                background: "linear-gradient(90deg, rgba(10,12,22,0.0) 0%, #0d101c 22%, #14182a 55%, #0a0d16 82%, rgba(10,12,22,0.0) 100%)",
                transform: "skewX(-6deg)",
                pointerEvents: "none",
              }}
            />
          )}
        </AbsoluteFill>
      );
    }
    case "matchCut": {
      // Crisp graphic Match Cut: quick scale-matched snap with delicate alignment flash ring
      const q = easeOut(clamp(f / Math.max(6, dur)));
      const ringOp = f < 7 ? (1 - f / 7) * 0.45 : 0;
      return (
        <AbsoluteFill style={{ transform: `scale(${1.05 - 0.05 * q})` }}>
          {children}
          {ringOp > 0.01 && (
            <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", pointerEvents: "none" }}>
              <div style={{ width: 320 + q * 220, height: 320 + q * 220, borderRadius: "50%", border: `4px solid rgba(255,244,210,${ringOp})` }} />
            </AbsoluteFill>
          )}
        </AbsoluteFill>
      );
    }
    case "zoom": {
      const q = easeOut(clamp(f / dur));
      return <AbsoluteFill style={{ opacity: q, transform: `scale(${1.25 - 0.25 * q})` }}>{children}</AbsoluteFill>;
    }
    default:
      return <AbsoluteFill style={{ opacity: interpolate(f, [0, dur], [0, 1], { extrapolateRight: "clamp" }) }}>{children}</AbsoluteFill>;
  }
};

const ShotScene: React.FC<{ shot: ResolvedShot; timeline: Timeline }> = ({ shot, timeline }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cast = timeline.story.cast;
  const format = timeline.story.format ?? "9:16";
  const location = shot.location ? timeline.locations?.[shot.location] : undefined;
  if (location) {
    return (
      <Scene3D shot={shot} cast={cast} location={location} objects={timeline.objects ?? {}} frame={f} fps={fps}
        before={timeline.shots[shot.index - 1]} after={timeline.shots[shot.index + 1]} locations={timeline.locations} qa={timeline.qa} light={shot.light ?? timeline.lightPreset} format={format} cleanMode={timeline.story.cleanMode} characterStyle={timeline.story.characterStyle} />
    );
  }
  return <Scene shot={shot} cast={cast} frame={f} fps={fps} />;
};

// ---------------------------------------------------------------- the mix
/** Every layer is written at half level so the sum cannot clip. The master (scripts/master-audio.ts) sets the final loudness. */
const HEADROOM = 0.5;
/** Used in the Studio preview. `npm run make` measures the real files and replaces these. */
export const DEFAULT_MIX: Mix = { voice: 1, music: 0.14, musicGap: 0.30, ambience: 0.16, sfx: 0.46 };
const FADE = 8; // frames an ambience takes to hand over to the next

/**
 * Builds a 0..1 attenuation envelope that drops music, ambience & SFX cleanly to true silence (0.0)
 * for ~0.58-0.66s right before any shot marked `silenceDrop: true` so the twist hits with maximum shock!
 */
const silenceDropCurve = (tl: Timeline, fps: number): Float32Array => {
  const n = tl.durationInFrames;
  const out = new Float32Array(n).fill(1);
  const rampOut = 3;
  const rampIn = 2;
  for (const s of tl.shots) {
    if (!s.silenceDrop || s.index === 0) continue;
    const prev = tl.shots[s.index - 1];
    const hitF = s.words[0] ? Math.round(s.words[0].start * fps) : s.from;
    const prevEndF = prev?.words.length ? Math.ceil(prev.words[prev.words.length - 1].end * fps) : Math.max(0, hitF - Math.round(0.68 * fps));
    const startF = Math.max(0, Math.min(hitF - Math.round(0.48 * fps), Math.max(prevEndF + 1, hitF - Math.round(0.68 * fps))));
    for (let f = startF; f < Math.min(n, hitF); f++) {
      const aOut = f - startF < rampOut ? 1 - (f - startF) / rampOut : 0;
      const aIn = hitF - f <= rampIn ? 1 - (hitF - f) / rampIn : 0;
      out[f] = Math.min(out[f], Math.max(aOut, aIn));
    }
  }
  return out;
};

/**
 * Music level for every frame. Under the voice it sits low; in a pause of 0.2 s or more it swells and fills the hole,
 * and it is already back down when the next word starts. Drops cleanly before any `silenceDrop` twist beat.
 */
const musicCurve = (tl: Timeline, mix: Mix, fps: number, dropEnv: Float32Array): Float32Array => {
  const n = tl.durationInFrames, talk = new Uint8Array(n);
  for (const w of tl.words) for (let f = Math.max(0, Math.floor((w.start - 0.03) * fps)); f <= Math.min(n - 1, Math.ceil((w.end + 0.03) * fps)); f++) talk[f] = 1;
  for (let f = 0, gap = 0; f <= n; f++) { // pauses too short to hear are not pauses
    if (f < n && !talk[f]) { gap++; continue; }
    if (gap > 0 && gap < Math.round(0.2 * fps) && f - gap > 0) talk.fill(1, f - gap, f);
    gap = 0;
  }
  const out = new Float32Array(n), ahead = 4; // look ahead, so the music is down before the word, not after it
  let level = mix.music;
  for (let f = 0; f < n; f++) {
    const speaking = talk[f] || talk[Math.min(n - 1, f + ahead)];
    const target = speaking ? mix.music : mix.musicGap;
    level += (target - level) * (target < level ? 0.55 : 0.4);
    out[f] = level * dropEnv[f] * Math.min(1, f / 12, (n - f) / 28);
  }
  return out;
};

function buildHookHeadline(rawTitle: string): string {
  const clean = rawTitle
    .replace(/\s*#shorts\s*$/i, "")
    .replace(/#\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  const firstClause = clean.split(/[:—–]/)[0]?.trim() || clean;
  const src = firstClause.length >= 12 && firstClause.length <= 40 ? firstClause : clean;
  if (src.length <= 36) return src.toUpperCase();
  const words = src.split(/\s+/).filter(Boolean);
  let out = "";
  for (const w of words.slice(0, 8)) {
    const cand = out ? `${out} ${w}` : w;
    if (cand.length > 36) break;
    out = cand;
  }
  const DANGLING = new Set(["trên", "mặt", "dưới", "trong", "với", "của", "và", "là", "mà", "khi", "nếu", "thì", "ở", "từ", "cho", "về", "đến", "bị", "được", "hóa", "hoá", "ra", "lại", "vẫn", "đang", "đã", "có", "không"]);
  const parts = out.split(/\s+/).filter(Boolean);
  while (parts.length > 3 && DANGLING.has(parts[parts.length - 1].toLowerCase())) {
    parts.pop();
  }
  const picked = parts.join(" ").replace(/[,:;–—-]+$/, "").trim();
  return picked.length >= 8 ? picked.toUpperCase() : "";
}

const SeriesAndSubscribeOverlay: React.FC<{ tl: Timeline; frame: number; fps: number }> = ({ tl, frame, fps }) => {
  const format = tl.story.format ?? "9:16";
  const isWide = format === "16:9";
  const t = frame / fps;
  const totalSec = tl.durationInFrames / fps;
  const topPx = isWide ? 40 : 94;

  // 1) Opening Hook Banner (disabled in cleanMode Shorts for 100% clean full-bleed Claude/v55 cinema!)
  const seriesText = (tl.story.seriesTag ?? "").normalize("NFC").trim();
  const hookHeadline = buildHookHeadline(tl.story.title ?? "");
  const showHook = tl.story.cleanMode === false && (hookHeadline.length >= 6 || seriesText.length >= 2) && t <= 2.2;
  const hookOp = showHook ? clamp(Math.min(t / 0.14, (2.2 - t) / 0.28)) : 0;
  const hookScale = showHook ? 0.92 + 0.08 * easeOut(clamp(t / 0.2)) : 1;

  // 2) Ultra-brief end-beat subscribe reminder (ONLY last 1.45s so viewers don't sense "video ending" early!)
  const ctaStart = totalSec - 1.45;
  const showSub = totalSec >= 15 && t >= ctaStart;
  const subAge = Math.max(0, t - ctaStart);
  const subOp = showSub ? clamp(Math.min(subAge / 0.18, (totalSec - t) / 0.16)) : 0;
  const subY = showSub ? Math.round((1 - easeOut(clamp(subAge / 0.22))) * -14) : 0;

  if (hookOp <= 0.01 && subOp <= 0.01) return null;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        alignItems: isWide ? "flex-start" : "center",
        justifyContent: "flex-start",
        paddingTop: topPx,
        paddingLeft: isWide ? 56 : 36,
        paddingRight: isWide ? 56 : 36,
      }}
    >
      {hookOp > 0.01 && (
        <div
          style={{
            opacity: hookOp,
            transform: `scale(${hookScale.toFixed(3)})`,
            display: "flex",
            flexDirection: "column",
            alignItems: isWide ? "flex-start" : "center",
            gap: 8,
            maxWidth: isWide ? 980 : 940,
            textAlign: isWide ? "left" : "center",
          }}
        >
          {seriesText.length >= 2 && (
            <div
              style={{
                padding: isWide ? "4px 14px" : "5px 18px",
                borderRadius: 999,
                background: "rgba(220, 38, 38, 0.90)",
                color: "#fff",
                fontFamily: FONT,
                fontSize: isWide ? 18 : 22,
                fontWeight: 900,
                letterSpacing: 0.8,
                textTransform: "uppercase",
                boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
              }}
            >
              {seriesText}
            </div>
          )}
          {hookHeadline.length >= 6 && (
            <div
              style={{
                padding: isWide ? "6px 18px" : "8px 22px",
                borderRadius: 16,
                background: "rgba(10, 12, 22, 0.72)",
                border: "2px solid rgba(255, 228, 72, 0.85)",
                boxShadow: "0 8px 24px rgba(0, 0, 0, 0.50)",
                color: "#ffe84f",
                fontFamily: FONT,
                fontSize: isWide ? 34 : 44,
                fontWeight: 900,
                lineHeight: 1.12,
                letterSpacing: 0.2,
                WebkitTextStroke: isWide ? "4px #0f0c14" : "5px #0f0c14",
                paintOrder: "stroke fill",
              }}
            >
              {hookHeadline}
            </div>
          )}
        </div>
      )}
      {subOp > 0.01 && (
        <div
          style={{
            opacity: subOp,
            transform: `translateY(${subY}px)`,
            padding: isWide ? "8px 20px" : "10px 26px",
            borderRadius: 999,
            background: "linear-gradient(135deg, rgba(220, 38, 38, 0.94), rgba(185, 28, 28, 0.94))",
            border: "2px solid rgba(255, 255, 255, 0.88)",
            boxShadow: "0 8px 20px rgba(0, 0, 0, 0.45)",
            color: "#fff",
            fontFamily: FONT,
            fontSize: isWide ? 22 : 28,
            fontWeight: 900,
            letterSpacing: 0.3,
          }}
        >
          {"🔔 ĐĂNG KÝ · 11:15 & 20:30"}
        </div>
      )}
    </AbsoluteFill>
  );
};

export const StoryVideo: React.FC<Timeline> = (tl) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { shots, qa } = tl;
  const mix = tl.mix ?? DEFAULT_MIX;
  const dropEnv = useMemo(() => silenceDropCurve(tl, fps), [tl.shots, tl.durationInFrames, fps]);
  const music = useMemo(() => musicCurve(tl, mix, fps, dropEnv), [tl.words, tl.durationInFrames, mix, fps, dropEnv]);
  const showCaptions = tl.story.burnCaptions === true && qa !== "matte" && qa !== "lights" && qa !== "sound";
  const showGrowthBadge = !tl.story.cinemaMode && qa !== "matte" && qa !== "lights" && qa !== "sound";
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {qa !== "sound" && shots.map((s, i) => {
        const next = shots[i + 1], flat = !(s.location && tl.locations?.[s.location]);
        const nextDur = next ? (next.transitionFrames ?? TRANS) : 0;
        const overlap = next && (OVERLAPS.has(next.transition) && !(next.transition === "whip" && next.location && tl.locations?.[next.location])) ? Math.max(next.transition === "wipePass" ? 8 : TRANS, nextDur) : 0;
        return (
          <Sequence key={i} from={s.from} durationInFrames={s.duration + overlap} name={`${i}: ${s.say.slice(0, 30)}`}>
            <ShotWrap shot={s} first={i === 0} flat={flat}>
              <ShotScene shot={s} timeline={tl} />
            </ShotWrap>
          </Sequence>
        );
      })}
      {qa !== "matte" && qa !== "lights" && qa !== "sound" && <PostFX frame={frame} />}
      {showCaptions && <KaraokeCaptions timeline={tl} frame={frame} fps={fps} />}
      {showGrowthBadge && <SeriesAndSubscribeOverlay tl={tl} frame={frame} fps={fps} />}
      {tl.voiceSrc && <Audio src={staticFile(tl.voiceSrc)} volume={mix.voice * HEADROOM} />}
      {tl.musicSrc && <Audio src={staticFile(tl.musicSrc)} loop volume={(f) => (music[clamp(f, 0, music.length - 1)] ?? 0) * HEADROOM} />}
      {(tl.ambience ?? []).map((a, i) => {
        const from = Math.max(0, a.from - FADE), to = Math.min(tl.durationInFrames, a.to + FADE), len = to - from;
        return (
          <Sequence key={`amb${i}`} from={from} durationInFrames={Math.max(1, len)} layout="none">
            <Audio src={staticFile(`ambience/${a.name}.wav`)} loop volume={(f) => mix.ambience * HEADROOM * (dropEnv[clamp(from + f, 0, dropEnv.length - 1)] ?? 1) * clamp(Math.min(f / (FADE * 2), (len - f) / (FADE * 2)))} />
          </Sequence>
        );
      })}
      {tl.sfx.map((c, i) => (
        <Sequence key={`sfx${i}`} from={Math.max(0, c.frame)} durationInFrames={Math.max(1, Math.min(4 * fps, tl.durationInFrames - c.frame))} layout="none">
          <Audio src={staticFile(`sfx/${c.name}.wav`)} volume={(f) => c.volume * mix.sfx * HEADROOM * (dropEnv[clamp(c.frame + f, 0, dropEnv.length - 1)] ?? 1)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
