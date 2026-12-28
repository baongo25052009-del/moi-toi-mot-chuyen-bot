import React from "react";
import { AbsoluteFill } from "remotion";
import { INK, clamp, easeOut, easeOutBack, rand, canvasSize, type VideoFormat } from "../theme";
import type { ResolvedShot } from "../schema";
import type { FX } from "../catalog";
import { CUSTOM_FX_REGISTRY, CUSTOM_FX_BLEND } from "../extensions/custom-fx";
import { FONT } from "../font";

type FxName = (typeof FX)[number] | (string & {});
type Pt = { x: number; y: number };

const Sparkle: React.FC<{ x: number; y: number; s: number; c?: string }> = ({ x, y, s, c = "#fff8d0" }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M 0 -30 Q 4 -4 30 0 Q 4 4 0 30 Q -4 4 -30 0 Q -4 -4 0 -30 Z" fill={c} />
);

const OneFx: React.FC<{ name: FxName; age: number; fps: number; focus: Pt; head: Pt; zoom: number; seed: number; total: number; format?: VideoFormat }> = ({ name, age, fps, focus, head, zoom, seed, total, format = "9:16" }) => {
  const { w: W, h: H } = canvasSize(format);
  const t = age / fps;
  const R = (i: number) => rand(i * 7.31 + seed * 100);
  const svg = (children: React.ReactNode, blend?: React.CSSProperties["mixBlendMode"]) => (
    <AbsoluteFill style={{ mixBlendMode: blend }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>{children}</svg>
    </AbsoluteFill>
  );
  const sz = Math.min(2.2, Math.max(0.7, zoom * 0.7));
  switch (name) {
    case "sparkle":
      return svg(
        Array.from({ length: 14 }).map((_, i) => {
          const a = R(i) * Math.PI * 2, d = (165 + R(i + 50) * 230) * sz;
          const ph = (t * 2.2 + R(i + 9)) % 1;
          const s = Math.sin(ph * Math.PI) * (0.48 + R(i + 3) * 0.78) * sz;
          return <Sparkle key={i} x={focus.x + Math.cos(a) * d} y={focus.y + Math.sin(a) * d * 0.8} s={s} />;
        }),
        "screen",
      );
    case "glow": {
      const k = 0.55 + 0.25 * Math.sin(t * 5);
      return (
        <AbsoluteFill style={{ mixBlendMode: "screen", background: `radial-gradient(circle at ${focus.x}px ${focus.y}px, rgba(255,226,140,${k}) 0px, rgba(255,200,90,${k * 0.4}) ${260 * sz}px, rgba(0,0,0,0) ${620 * sz}px)` }} />
      );
    }
    case "rain":
      return svg(
        <g>
          <rect width={W} height={H} fill="rgba(12,20,44,0.22)" />
          {/* Distant fine wind-slanted rain sheet */}
          {Array.from({ length: 95 }).map((_, i) => {
            const x = ((R(i + 91) * (W + 520) - age * 11) % (W + 520) + W + 520) % (W + 520) - 260;
            const y = ((R(i + 411) * H + age * (36 + R(i) * 14)) % (H + 220)) - 110;
            return <line key={`f${i}`} x1={x} y1={y} x2={x - 16} y2={y + 62} stroke="rgba(165,198,245,0.28)" strokeWidth={1.7} strokeLinecap="round" />;
          })}
          {/* Crisp closer diagonal rain streaks */}
          {Array.from({ length: 80 }).map((_, i) => {
            const x = ((R(i) * (W + 560) - age * 17) % (W + 560) + W + 560) % (W + 560) - 280;
            const y = ((R(i + 300) * H + age * (62 + R(i) * 26)) % (H + 240)) - 120;
            return <line key={`n${i}`} x1={x} y1={y} x2={x - 26} y2={y + 98} stroke="rgba(218,236,255,0.52)" strokeWidth={2.4 + (i % 3) * 0.55} strokeLinecap="round" />;
          })}
          {/* Subtle sidewalk/puddle bounce rings */}
          {Array.from({ length: 9 }).map((_, i) => {
            const cy = H * (0.72 + R(i + 71) * 0.24);
            const cx = 80 + R(i + 17) * (W - 160);
            const p = ((age * (0.045 + R(i) * 0.03) + R(i + 31)) % 1);
            return <ellipse key={`p${i}`} cx={cx} cy={cy} rx={6 + p * 34} ry={2 + p * 8} fill="none" stroke={`rgba(205,228,255,${(1 - p) * 0.34})`} strokeWidth={2.2} />;
          })}
        </g>,
      );
    case "splash": {
      const k = Math.min(1, age / 48);
      if (k >= 1) return null;
      const spread = Math.sin(k * Math.PI * 0.65);
      const ox = focus.x;
      const oy = Math.min(H * 0.88, focus.y + 260);
      const fade = k < 0.65 ? 0.9 : Math.max(0, 0.9 * (1 - (k - 0.65) / 0.35));
      return svg(
        <g opacity={fade}>
          {/* Ground-level wave splash fanning around ankles/shins (never stamps ovals over eyes!) */}
          {Array.from({ length: 16 }).map((_, i) => {
            const ang = -Math.PI * (0.06 + (i / 15) * 0.88);
            const spd = 185 + R(i + 5) * 320;
            const px = ox + Math.cos(ang) * spd * spread * 1.15 - 90 * (1 - k);
            const py = oy + Math.sin(ang) * spd * spread * 0.55 + 180 * k * k;
            const rx = 15 + R(i + 29) * 18;
            const ry = 6 + R(i + 47) * 8;
            const rot = (ang * 180) / Math.PI + 90;
            return (
              <ellipse
                key={`w${i}`}
                cx={px}
                cy={py}
                rx={rx * (0.65 + k * 0.38)}
                ry={ry * (0.65 + k * 0.25)}
                transform={`rotate(${rot.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})`}
                fill={i % 3 === 0 ? "#e6f4ff" : i % 2 === 0 ? "#9ec8f5" : "#6090cc"}
                stroke="#162033"
                strokeWidth={2.2}
                opacity={0.78}
              />
            );
          })}
          {/* Fine dynamic spray droplets around lower torso/legs */}
          {Array.from({ length: 24 }).map((_, i) => {
            const ang = -Math.PI * (0.05 + R(i + 101) * 0.9);
            const spd = 240 + R(i + 131) * 380;
            const px = ox + Math.cos(ang) * spd * k * 1.1 + (R(i + 211) - 0.5) * 100 * k;
            const py = oy + Math.sin(ang) * spd * k * 0.65 + 240 * k * k;
            const sz = 4.5 + R(i + 251) * 7;
            const rot = (ang * 180) / Math.PI + 90;
            return (
              <path
                key={`d${i}`}
                d={`M 0 ${-sz * 1.6} Q ${sz * 0.8} ${sz * 0.2} 0 ${sz} Q ${-sz * 0.8} ${sz * 0.2} 0 ${-sz * 1.6} Z`}
                transform={`translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${rot.toFixed(1)})`}
                fill={i % 2 === 0 ? "#e0f2fe" : "#93c5fd"}
                stroke="#162033"
                strokeWidth={1.8}
              />
            );
          })}
        </g>,
      );
    }
    case "drips": {
      return svg(
        <g>
          {Array.from({ length: 12 }).map((_, i) => {
            const cyc = (age * (0.022 + R(i + 13) * 0.015) + R(i + 37)) % 1;
            const dx = (R(i + 7) - 0.5) * 300;
            const px = focus.x + dx;
            const py = focus.y - 170 + R(i + 23) * 130 + cyc * cyc * 310;
            const op = cyc < 0.15 ? cyc / 0.15 : cyc > 0.85 ? (1 - cyc) / 0.15 : 0.92;
            const r = 6 + (i % 3) * 2.5;
            return (
              <path
                key={`dr${i}`}
                d={`M ${px} ${py - r * 1.6} Q ${px + r} ${py} ${px} ${py + r} Q ${px - r} ${py} ${px} ${py - r * 1.6} Z`}
                fill="#c7e4ff"
                stroke="#1e2a42"
                strokeWidth={2.2}
                opacity={op}
              />
            );
          })}
        </g>,
      );
    }
    case "snow":
      return svg(
        Array.from({ length: 120 }).map((_, i) => {
          const x = (R(i) * W + Math.sin(t * 1.5 + i) * 30 + W) % W;
          const y = (R(i + 500) * H + age * (2.5 + R(i) * 3)) % H;
          return <circle key={i} cx={x} cy={y} r={3 + R(i + 7) * 7} fill="#fff" opacity={0.85} />;
        }),
      );
    case "dust":
      return svg(
        Array.from({ length: 50 }).map((_, i) => {
          const x = (R(i) * W + Math.sin(t * 0.6 + i) * 60 + age * 0.4) % W;
          const y = (R(i + 70) * H - age * (0.3 + R(i) * 0.6) + H) % H;
          return <circle key={i} cx={x} cy={y} r={2 + R(i + 3) * 4} fill="#fff6d8" opacity={0.25 + 0.4 * Math.abs(Math.sin(t + i))} />;
        }),
        "screen",
      );
    case "confetti":
    case "money":
      return svg(
        Array.from({ length: name === "money" ? 24 : 90 }).map((_, i) => {
          const baseX = R(i) * W + Math.sin(t * 3 + i) * 45;
          const y = -100 + ((R(i + 90) * 600 + age * (10 + R(i) * 8)) % (H + 300));
          const rot = t * 200 * (R(i + 4) - 0.5) + i * 40;
          if (name === "money") {
            // Keep banknotes vibrant around the frame without blocking faces at mid-screen
            const inFaceBand = y > H * 0.36 && y < H * 0.62 && baseX > W * 0.22 && baseX < W * 0.78;
            const x = inFaceBand ? (baseX < W * 0.5 ? baseX * 0.48 : W - (W - baseX) * 0.48) : baseX;
            const sc = 0.72 + R(i) * 0.36;
            return (
              <g key={i} opacity={0.9} transform={`translate(${x} ${y}) rotate(${rot}) scale(${sc}, ${sc * Math.max(0.18, Math.abs(Math.cos(t * 4 + i)))})`}>
                <rect x={-44} y={-20} width={88} height={40} rx={4} fill="#8fd17a" stroke={INK} strokeWidth={3.5} />
                <circle r={11} fill="#5fa84a" />
              </g>
            );
          }
          return <rect key={i} x={baseX} y={y} width={18} height={30} transform={`rotate(${rot} ${baseX} ${y})`} fill={["#ff4a5a", "#ffd23a", "#4ab8ff", "#5fd06a", "#c46aff"][i % 5]} />;
        }),
      );
    case "debris":
    case "explosion": {
      const flash = name === "explosion" ? clamp(1 - age / 10) : 0;
      return svg(
        <g>
          {name === "explosion" && (
            <g>
              <circle cx={focus.x} cy={focus.y} r={easeOut(clamp(age / 12)) * 700} fill="#ffb02e" opacity={clamp(1 - age / 18)} />
              <circle cx={focus.x} cy={focus.y} r={easeOut(clamp(age / 10)) * 420} fill="#fff2a0" opacity={clamp(1 - age / 14)} />
              {Array.from({ length: 10 }).map((_, i) => {
                const a = (i / 10) * Math.PI * 2;
                const d = 200 + easeOut(clamp(age / 30)) * 360;
                return <circle key={i} cx={focus.x + Math.cos(a) * d} cy={focus.y + Math.sin(a) * d - age * 3} r={(90 + R(i) * 60) * clamp(1 - age / 60)} fill="#6a6a72" opacity={0.75} />;
              })}
            </g>
          )}
          {Array.from({ length: 36 }).map((_, i) => {
            const a = R(i) * Math.PI * 2;
            const v = 18 + R(i + 1) * 30;
            const x = focus.x + Math.cos(a) * v * age;
            const y = focus.y + Math.sin(a) * v * age * 0.7 + 0.9 * age * age;
            const c = ["#f79ab4", "#ffffff", "#c9ced6", "#e8c46a", "#a0683a"][i % 5];
            return <path key={i} transform={`translate(${x} ${y}) rotate(${age * 20 * (R(i + 2) - 0.5) * 2})`} d={`M 0 -18 L ${14 + R(i) * 10} 6 L -12 12 Z`} fill={c} stroke={INK} strokeWidth={3} />;
          })}
          <rect width={W} height={H} fill="#fff" opacity={flash * 0.8} />
        </g>,
      );
    }
    case "smoke":
      // Soft smoke column rising BEHIND the crank, off to the fire side.
      // E27 v4 (QC v3 S14): flat grey ellipses read as soap bubbles — each
      // puff now fades out with a radial gradient (no hard rim) and the
      // puffs are bigger, tighter and more numerous so they merge into one
      // continuous soft column instead of separate bubbles.
      return svg(
        <g>
          <defs>
            <radialGradient id="smokeSoft">
              <stop offset="0" stopColor="#8a8f96" stopOpacity="0.50" />
              <stop offset="0.55" stopColor="#8a8f96" stopOpacity="0.30" />
              <stop offset="1" stopColor="#8a8f96" stopOpacity="0" />
            </radialGradient>
          </defs>
          {Array.from({ length: 22 }).map((_, i) => {
            const life = ((t * 0.55 + R(i)) % 1);
            const colX = focus.x + 140;
            const x = colX + (R(i + 3) - 0.5) * 70 + Math.sin(life * 3 + i * 2) * 30;
            const y = focus.y + 170 - life * 640;
            const r = 46 + life * 66;
            return <ellipse key={i} cx={x} cy={y} rx={r} ry={r * 1.25} fill="url(#smokeSoft)" opacity={Math.pow(1 - life, 0.6)} />;
          })}
        </g>,
      );
    case "fire":
      return svg(
        Array.from({ length: 26 }).map((_, i) => {
          const life = ((t * 1.4 + R(i)) % 1);
          const x = (i / 25) * W + Math.sin(t * 6 + i) * 20;
          const y = H + 60 - life * 520;
          return <ellipse key={i} cx={x} cy={y} rx={70 * (1 - life) + 20} ry={110 * (1 - life) + 30} fill={life < 0.4 ? "#ffd23a" : "#ff6a1a"} opacity={(1 - life) * 0.85} />;
        }),
        "screen",
      );
    case "speedlines":
      return svg(
        Array.from({ length: 48 }).map((_, i) => {
          const a = (i / 48) * Math.PI * 2 + R(i) * 0.1;
          const r0 = 380 + R(i + Math.floor(age / 2)) * 200;
          return <line key={i} x1={W / 2 + Math.cos(a) * r0} y1={H / 2 + Math.sin(a) * r0} x2={W / 2 + Math.cos(a) * 1500} y2={H / 2 + Math.sin(a) * 1500} stroke="#fff" strokeWidth={4 + R(i) * 10} opacity={0.6} />;
        }),
      );
    case "flash":
      return <AbsoluteFill style={{ backgroundColor: "#fff", opacity: clamp(1 - age / 9) * 0.9 }} />;
    case "lightning": {
      const on = age < 3 || (age > 6 && age < 9);
      const pts = Array.from({ length: 9 }).map((_, i) => `${W * 0.6 + (R(i + 11) - 0.5) * 300},${i * 140 - 100}`);
      return svg(
        <g>
          <rect width={W} height={H} fill="#e8f0ff" opacity={on ? 0.28 : 0} />
          {on && <polyline points={pts.join(" ")} fill="none" stroke="#fff" strokeWidth={14} strokeLinejoin="bevel" />}
        </g>,
      );
    }
    case "cracks":
    case "rage": {
      const grow = easeOut(clamp(age / 16));
      const col = name === "rage" ? "#e3202a" : "#ffffff";
      return svg(
        <g>
          {name === "rage" && <rect width={W} height={H} fill="#ff1020" opacity={0.18 * grow} style={{ mixBlendMode: "multiply" }} />}
          {Array.from({ length: 9 }).map((_, i) => {
            const a = (i / 9) * Math.PI * 2 + R(i);
            let x = focus.x, y = focus.y;
            const segs: string[] = [`M ${x} ${y}`];
            const n = 6;
            for (let k = 0; k < n * grow; k++) {
              const ang = a + (R(i * 10 + k) - 0.5) * 1.2;
              x += Math.cos(ang) * 70 * sz; y += Math.sin(ang) * 70 * sz;
              segs.push(`L ${x} ${y}`);
            }
            return <path key={i} d={segs.join(" ")} stroke={col} strokeWidth={name === "rage" ? 9 : 6} fill="none" strokeLinecap="round" opacity={0.9} />;
          })}
        </g>,
      );
    }
    case "hearts":
    case "zzz":
    case "question":
    case "exclaim":
      return svg(
        Array.from({ length: name === "exclaim" ? 1 : name === "question" ? 3 : 4 }).map((_, i) => {
          const life = name === "exclaim" || name === "question" ? 0 : (t * 0.7 + i / 4) % 1;
          const x = head.x + (name === "question" ? (i - 1) * 90 * sz : name === "exclaim" ? 90 * sz : 40 * sz + life * 80 + i * 10);
          const y = head.y - (name === "exclaim" ? 92 * sz : 60 * sz) - life * 260 * sz + (name === "question" ? Math.sin(t * 5 + i) * 12 - (i === 1 ? 30 : 0) : 0);
          const s = (name === "exclaim" ? easeOutBack(clamp(age / 8)) : name === "question" ? easeOutBack(clamp((age - i * 3) / 8)) : 1) * sz;
          const op = name === "hearts" || name === "zzz" ? 1 - life : 1;
          const txt = name === "zzz" ? "Z" : name === "question" ? "?" : "!";
          if (name === "hearts")
            return <path key={i} opacity={op} transform={`translate(${x} ${y}) scale(${s})`} d="M 0 20 C -40 -6 -30 -40 -12 -40 C -4 -40 0 -32 0 -26 C 0 -32 4 -40 12 -40 C 30 -40 40 -6 0 20 Z" fill="#ff4a6a" stroke={INK} strokeWidth={4} />;
          return (
            <text key={i} opacity={op} x={x} y={y} transform={`scale(1)`} fontFamily={FONT} fontWeight={900} fontSize={110 * s} textAnchor="middle" fill={name === "exclaim" ? "#ff3b30" : "#ffffff"} stroke={INK} strokeWidth={10 * s} paintOrder="stroke">
              {txt}
            </text>
          );
        }),
      );
    case "sweat":
      // v10 fix: keep nervous sweat drops anchored tightly beside the character's temple/cheek (never floating onto the ceiling!)
      return svg(
        Array.from({ length: 3 }).map((_, i) => {
          const life = (t * 1.45 + i / 3) % 1;
          const side = i === 1 ? -1 : 1;
          const x = head.x + side * (62 + life * 24 + i * 5) * sz;
          const y = head.y + (42 + life * 46 - Math.sin(life * Math.PI) * 8) * sz;
          return (
            <path
              key={i}
              opacity={Math.sin(life * Math.PI) * 0.95}
              transform={`translate(${x} ${y}) scale(${sz * 0.72})`}
              d="M 0 -20 Q -14 2 -9 10 Q 0 17 9 10 Q 14 2 0 -20 Z"
              fill="#9fd8ff"
              stroke={INK}
              strokeWidth={4}
            />
          );
        }),
      );
    case "stars":
      return svg(
        Array.from({ length: 5 }).map((_, i) => {
          const a = t * 5 + (i / 5) * Math.PI * 2;
          return <Sparkle key={i} x={head.x + Math.cos(a) * 110 * sz} y={head.y - 40 * sz + Math.sin(a) * 30 * sz} s={0.9 * sz} c="#ffe24a" />;
        }),
      );
    case "ripples":
      return svg(
        Array.from({ length: 4 }).map((_, i) => {
          const life = (t * 0.8 + i / 4) % 1;
          return <ellipse key={i} cx={focus.x} cy={focus.y} rx={life * 700} ry={life * 260} fill="none" stroke="#ffffff" strokeWidth={8} opacity={(1 - life) * 0.8} />;
        }),
        "screen",
      );
    case "redtint":
      return <AbsoluteFill style={{ backgroundColor: "#ff2030", opacity: 0.25 * clamp(age / 8), mixBlendMode: "multiply" }} />;
    case "bluetint":
      return <AbsoluteFill style={{ backgroundColor: "#3050ff", opacity: 0.25 * clamp(age / 8), mixBlendMode: "multiply" }} />;
    case "darken":
      return <AbsoluteFill style={{ backgroundColor: "#000", opacity: 0.45 * clamp(age / 10) }} />;
    case "spotlight":
      return (
        <AbsoluteFill style={{ background: `radial-gradient(circle at ${focus.x}px ${focus.y}px, rgba(0,0,0,0) ${300 * sz}px, rgba(0,0,0,${0.78 * clamp(age / 10)}) ${520 * sz}px)` }} />
      );
    case "godrays":
      return svg(
        <g>
          <defs>
            <radialGradient id={`grSoft${Math.round(seed * 999)}`} cx="0.18" cy="-0.05" r="0.88">
              <stop offset="0" stopColor="#fff4d2" stopOpacity={0.18} />
              <stop offset="0.45" stopColor="#ffe8b0" stopOpacity={0.07} />
              <stop offset="1" stopColor="#ffe8b0" stopOpacity={0} />
            </radialGradient>
            <linearGradient id={`grShaft${Math.round(seed * 999)}`} x1={0} y1={0} x2={0.8} y2={1}>
              <stop offset="0" stopColor="#fff6d8" stopOpacity={0.11} />
              <stop offset="0.65" stopColor="#fff2c8" stopOpacity={0.03} />
              <stop offset="1" stopColor="#fff2c8" stopOpacity={0} />
            </linearGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#grSoft${Math.round(seed * 999)})`} />
          {[0, 1, 2].map((i) => (
            <polygon
              key={i}
              points={`${-80 + i * 240},-120 ${120 + i * 240 + Math.sin(t * 0.7 + i) * 14},-120 ${680 + i * 310},${H} ${340 + i * 290},${H}`}
              fill={`url(#grShaft${Math.round(seed * 999)})`}
              opacity={0.55 + 0.15 * Math.sin(t * 0.9 + i * 1.4)}
            />
          ))}
        </g>,
        "screen",
      );
    case "fireflies":
      return svg(
        <g>
          <defs>
            <radialGradient id="ffGlow">
              <stop offset="0" stopColor="#fffbd6" stopOpacity="1" />
              <stop offset="0.35" stopColor="#ffd86b" stopOpacity="0.65" />
              <stop offset="1" stopColor="#ffaa22" stopOpacity="0" />
            </radialGradient>
          </defs>
          {Array.from({ length: 34 }).map((_, i) => {
            const x = ((R(i) * W + Math.sin(t * (0.7 + R(i + 2) * 0.6) + i * 2.1) * 75 + age * (R(i + 5) - 0.5) * 1.2) % W + W) % W;
            const y = ((R(i + 40) * H + Math.cos(t * (0.6 + R(i + 3) * 0.5) + i * 1.7) * 55 - age * 0.45) % H + H) % H;
            const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * (2.2 + R(i + 7) * 2.5) + i * 4), 2);
            const r = (9 + R(i + 11) * 15) * (0.75 + 0.35 * pulse);
            return <circle key={i} cx={x} cy={y} r={r} fill="url(#ffGlow)" opacity={pulse * 0.92} />;
          })}
        </g>,
        "screen",
      );
    case "petals":
      return svg(
        Array.from({ length: 58 }).map((_, i) => {
          const x = ((R(i) * (W + 240) - age * (2.6 + R(i + 1) * 2.2) + Math.sin(t * 2.2 + i) * 44) % (W + 240) + (W + 240)) % (W + 240) - 120;
          const y = ((R(i + 80) * (H + 200) + age * (3.2 + R(i + 4) * 2.8)) % (H + 200)) - 100;
          const rot = t * (70 + R(i + 9) * 80) * (i % 2 ? 1 : -1) + i * 33;
          const s = (0.65 + R(i + 12) * 0.85) * (0.6 + 0.4 * Math.abs(Math.cos(t * 2.6 + i)));
          const fill = ["#ffc2d8", "#ffa6c8", "#ffe0ec", "#ff8fb8"][i % 4];
          return (
            <path
              key={i}
              transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}
              d="M 0 -14 C 10 -8 10 8 0 14 C -10 8 -10 -8 0 -14 Z"
              fill={fill}
              opacity={0.86}
            />
          );
        }),
      );
    case "leaves":
      return svg(
        Array.from({ length: 42 }).map((_, i) => {
          const x = ((R(i) * (W + 260) - age * (3.4 + R(i + 2) * 2.5) + Math.sin(t * 2.0 + i) * 58) % (W + 260) + (W + 260)) % (W + 260) - 130;
          const y = ((R(i + 90) * (H + 220) + age * (4.0 + R(i + 5) * 3.0)) % (H + 220)) - 110;
          const rot = t * (90 + R(i + 8) * 90) * (i % 2 ? 1 : -1) + i * 47;
          const s = 0.75 + R(i + 15) * 0.8;
          const fill = ["#e87028", "#f0a42e", "#c83c2a", "#d98824"][i % 4];
          return (
            <path
              key={i}
              transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}
              d="M 0 -18 C 14 -6 12 10 0 18 C -12 10 -14 -6 0 -18 Z"
              fill={fill}
              stroke={INK}
              strokeWidth={2.5}
              opacity={0.9}
            />
          );
        }),
      );
    case "embers":
      return svg(
        Array.from({ length: 48 }).map((_, i) => {
          const life = (t * (0.45 + R(i + 3) * 0.45) + R(i)) % 1;
          const x = ((R(i + 20) * W + Math.sin(t * 3.5 + i * 2.3) * 45 + age * 0.8) % W + W) % W;
          const y = H + 40 - life * (H * 0.88);
          const r = (2.5 + R(i + 9) * 5) * (1 - life * 0.55);
          const col = life < 0.3 ? "#fff4b0" : life < 0.7 ? "#ff9b28" : "#ff4b1a";
          return <circle key={i} cx={x} cy={y} r={r} fill={col} opacity={Math.sin(life * Math.PI) * 0.92} />;
        }),
        "screen",
      );
    case "bokeh":
      return svg(
        <g>
          <defs>
            <radialGradient id="bkWarm"><stop offset="0" stopColor="#ffe8b0" stopOpacity="0.28" /><stop offset="0.72" stopColor="#ffcf80" stopOpacity="0.16" /><stop offset="1" stopColor="#ffcf80" stopOpacity="0" /></radialGradient>
            <radialGradient id="bkCool"><stop offset="0" stopColor="#a8e4ff" stopOpacity="0.24" /><stop offset="0.72" stopColor="#80c8ff" stopOpacity="0.14" /><stop offset="1" stopColor="#80c8ff" stopOpacity="0" /></radialGradient>
            <radialGradient id="bkPink"><stop offset="0" stopColor="#ffa8e2" stopOpacity="0.24" /><stop offset="0.72" stopColor="#ff74cc" stopOpacity="0.13" /><stop offset="1" stopColor="#ff74cc" stopOpacity="0" /></radialGradient>
          </defs>
          {Array.from({ length: 18 }).map((_, i) => {
            const x = ((R(i) * W + Math.sin(t * 0.45 + i * 1.9) * 55) % W + W) % W;
            const y = ((R(i + 30) * H + Math.cos(t * 0.35 + i * 1.3) * 40 - age * 0.3) % H + H) % H;
            const r = 45 + R(i + 10) * 95;
            const gId = i % 3 === 0 ? "bkWarm" : i % 3 === 1 ? "bkCool" : "bkPink";
            return <circle key={i} cx={x} cy={y} r={r} fill={`url(#${gId})`} opacity={0.55 + 0.35 * Math.sin(t * 1.2 + i)} />;
          })}
        </g>,
        "screen",
      );
    case "glitch": {
      const burst = (age % 18) < 5 || age < 8;
      if (!burst) return null;
      return svg(
        <g>
          {Array.from({ length: 12 }).map((_, i) => {
            const y = R(i + Math.floor(age / 2) * 17) * H;
            const h = 10 + R(i + 3 + Math.floor(age / 2)) * 42;
            const x = (R(i + 7 + age) - 0.5) * 240;
            const c = i % 3 === 0 ? "rgba(0,240,255,0.28)" : i % 3 === 1 ? "rgba(255,40,180,0.28)" : "rgba(255,255,255,0.20)";
            return <rect key={i} x={x} y={y} width={W} height={h} fill={c} />;
          })}
        </g>,
        "screen",
      );
    }
    case "scanlines":
      return (
        <AbsoluteFill
          style={{
            backgroundImage: "repeating-linear-gradient(180deg, rgba(0,0,0,0.16) 0px, rgba(0,0,0,0.16) 2px, rgba(255,255,255,0) 2px, rgba(255,255,255,0) 6px)",
            opacity: 0.55,
            pointerEvents: "none",
          }}
        />
      );
    case "vignettePulse": {
      const p = 0.42 + 0.24 * Math.pow(0.5 + 0.5 * Math.sin(t * 5.2), 2);
      return (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 76% 68% at 50% 48%, rgba(0,0,0,0) 46%, rgba(8,4,18,${p.toFixed(2)}) 100%)`,
            pointerEvents: "none",
          }}
        />
      );
    }
    case "shockwave": {
      const k = clamp(age / 18);
      if (k >= 1) return null;
      const r = easeOut(k) * 780 * sz;
      return svg(
        <g>
          <circle cx={focus.x} cy={focus.y} r={r} fill="none" stroke="#ffffff" strokeWidth={24 * (1 - k) + 3} opacity={(1 - k) * 0.9} />
          <circle cx={focus.x} cy={focus.y} r={r * 0.78} fill="none" stroke="#ffe49e" strokeWidth={10 * (1 - k) + 2} opacity={(1 - k) * 0.65} />
        </g>,
        "screen",
      );
    }
    case "lensflare": {
      const k = 0.6 + 0.25 * Math.sin(t * 2.2);
      return svg(
        <g>
          <defs>
            <linearGradient id="lfStreak" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#80d8ff" stopOpacity="0" />
              <stop offset="0.35" stopColor="#b8ecff" stopOpacity="0.35" />
              <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.85" />
              <stop offset="0.65" stopColor="#b8ecff" stopOpacity="0.35" />
              <stop offset="1" stopColor="#80d8ff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x={0} y={focus.y - 10} width={W} height={20} fill="url(#lfStreak)" opacity={k * 0.75} />
          <rect x={0} y={focus.y - 3} width={W} height={6} fill="url(#lfStreak)" opacity={k} />
          <circle cx={W - focus.x * 0.75} cy={H - focus.y * 0.65} r={52} fill="#88d8ff" opacity={0.14 * k} />
          <circle cx={focus.x * 0.55 + W * 0.22} cy={focus.y * 0.55 + H * 0.22} r={28} fill="#ffd894" opacity={0.18 * k} />
        </g>,
        "screen",
      );
    }
    case "fogCrawl":
      // Controlled low eerie mist wisps — NEVER swallows floor, shoes, or contact shadows!
      return svg(
        <g>
          <defs>
            <radialGradient id="fogPuff">
              <stop offset="0" stopColor="#a8d4e0" stopOpacity="0.14" />
              <stop offset="0.55" stopColor="#7aa6b6" stopOpacity="0.06" />
              <stop offset="1" stopColor="#4c7a88" stopOpacity="0" />
            </radialGradient>
          </defs>
          {Array.from({ length: 5 }).map((_, i) => {
            const x = ((R(i) * (W + 420) + age * (1.4 + R(i + 2) * 1.6) * (i % 2 ? 1 : -1)) % (W + 420) + (W + 420)) % (W + 420) - 210;
            const y = H - 68 - R(i + 5) * 115 + Math.sin(t * 1.1 + i) * 14;
            const rx = 210 + R(i + 7) * 110;
            const ry = 44 + R(i + 9) * 26;
            return <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill="url(#fogPuff)" opacity={0.34} />;
          })}
        </g>,
        "screen",
      );
    case "bloodVignette": {
      const pulse = 0.42 + 0.26 * Math.pow(0.5 + 0.5 * Math.sin(t * 6.0), 2);
      return (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 74% 66% at 50% 48%, rgba(0,0,0,0) 42%, rgba(155,10,20,${pulse.toFixed(2)}) 100%)`,
            pointerEvents: "none",
          }}
        />
      );
    }
    case "magicCircle": {
      const rot = t * 44;
      const r = 210 * sz * easeOutBack(clamp(age / 12));
      return svg(
        <g transform={`translate(${focus.x} ${focus.y}) rotate(${rot})`} opacity={0.88}>
          <circle cx={0} cy={0} r={r} fill="none" stroke="#92f8ff" strokeWidth={6} />
          <circle cx={0} cy={0} r={r * 0.84} fill="none" stroke="#ffd870" strokeWidth={3.5} strokeDasharray="16 10" />
          <polygon
            points={Array.from({ length: 6 }).map((_, i) => {
              const a = (i * Math.PI) / 3;
              return `${Math.cos(a) * r * 0.82},${Math.sin(a) * r * 0.82}`;
            }).join(" ")}
            fill="none"
            stroke="#c68cff"
            strokeWidth={4}
          />
          {Array.from({ length: 8 }).map((_, i) => {
            const a = (i * Math.PI) / 4;
            return <circle key={i} cx={Math.cos(a) * r * 0.92} cy={Math.sin(a) * r * 0.92} r={8 * sz} fill="#fff4b8" />;
          })}
        </g>,
        "screen",
      );
    }
    case "portalSwirl": {
      const rot = t * 90;
      const grow = easeOut(clamp(age / 14));
      return svg(
        <g transform={`translate(${focus.x} ${focus.y})`}>
          {Array.from({ length: 5 }).map((_, i) => {
            const r = (95 + i * 52) * sz * grow;
            const col = i % 2 === 0 ? "#52f4ff" : "#c658ff";
            return (
              <ellipse
                key={i}
                cx={0}
                cy={0}
                rx={r}
                ry={r * 1.18}
                fill="none"
                stroke={col}
                strokeWidth={9 - i}
                strokeDasharray={`${55 + i * 18} ${26 + i * 10}`}
                transform={`rotate(${rot * (i % 2 ? -1 : 1) + i * 36})`}
                opacity={0.78 - i * 0.1}
              />
            );
          })}
        </g>,
        "screen",
      );
    }
    case "comicBam": {
      // Hollow peripheral comic impact rays strictly outside the character's head/body (center stays 100% clear!)
      const pop = easeOutBack(clamp(age / 7));
      const fade = clamp(1 - Math.max(0, age - 14) / 12);
      if (fade <= 0) return null;
      const rIn = 235 * sz * pop;
      const rOut = 375 * sz * pop;
      return svg(
        <g opacity={fade * 0.92}>
          {Array.from({ length: 14 }).map((_, i) => {
            const a = (i / 14) * Math.PI * 2 + 0.12;
            const spread = 0.085;
            const p1 = `${focus.x + Math.cos(a - spread) * rIn},${focus.y + Math.sin(a - spread) * rIn}`;
            const pTip = `${focus.x + Math.cos(a) * (i % 2 === 0 ? rOut : rOut * 0.86)},${focus.y + Math.sin(a) * (i % 2 === 0 ? rOut : rOut * 0.86)}`;
            const p2 = `${focus.x + Math.cos(a + spread) * rIn},${focus.y + Math.sin(a + spread) * rIn}`;
            return (
              <polygon
                key={i}
                points={`${p1} ${pTip} ${p2}`}
                fill={i % 2 === 0 ? "#ffe135" : "#ff5c38"}
                stroke={INK}
                strokeWidth={5}
                strokeLinejoin="round"
              />
            );
          })}
        </g>,
      );
    }
    case "redSiren": {
      // Pulsing crimson lie-detector siren beacon glowing cleanly ABOVE the character's head (zero hair/face overlap!)
      const pulse = 0.62 + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(t * 14), 2);
      const sx = clamp(head.x, 120, W - 120);
      const sy = Math.max(76, head.y - 168 * sz);
      const bs = Math.max(0.72, Math.min(1.16, sz * 0.80));
      return svg(
        <g>
          <defs>
            <radialGradient id={`sirenGlow${seed}`}>
              <stop offset="0" stopColor="#ff2438" stopOpacity={0.78 * pulse} />
              <stop offset="0.45" stopColor="#ff1e30" stopOpacity={0.34 * pulse} />
              <stop offset="1" stopColor="#ff1020" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx={sx} cy={sy - 14 * bs} r={145 * bs * (0.88 + 0.22 * pulse)} fill={`url(#sirenGlow${seed})`} />
          {Array.from({ length: 8 }).map((_, i) => {
            const a = (i / 8) * Math.PI * 2 + t * 2.4;
            const r0 = 42 * bs;
            const r1 = (78 + 24 * pulse) * bs;
            return (
              <line
                key={i}
                x1={sx + Math.cos(a) * r0}
                y1={sy - 14 * bs + Math.sin(a) * r0}
                x2={sx + Math.cos(a) * r1}
                y2={sy - 14 * bs + Math.sin(a) * r1}
                stroke="#ff4455"
                strokeWidth={6 * bs}
                strokeLinecap="round"
                opacity={0.75 * pulse}
              />
            );
          })}
          <g transform={`translate(${sx} ${sy}) scale(${bs})`}>
            <rect x={-32} y={2} width={64} height={16} rx={5} fill="#262938" stroke={INK} strokeWidth={4.5} />
            <path d="M -24 2 L -20 -26 C -18 -44 18 -44 20 -26 L 24 2 Z" fill="#ef1828" stroke={INK} strokeWidth={4.5} />
            <ellipse cx={-6} cy={-22} rx={6} ry={11} fill="#ffd6da" opacity={0.85 * pulse} />
          </g>
        </g>,
      );
    }
    case "spotlightScan": {
      const sweep = Math.sin(t * 2.4 + seed) * 28;
      const cx = W * 0.5 + Math.sin(t * 1.8) * 240;
      return svg(
        <g>
          <defs>
            <linearGradient id="scanCone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff4c4" stopOpacity="0.46" />
              <stop offset="0.7" stopColor="#a8d8ff" stopOpacity="0.16" />
              <stop offset="1" stopColor="#a8d8ff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon
            points={`${cx - 35},-40 ${cx + 35},-40 ${cx + 360 + sweep * 10},${H + 80} ${cx - 360 + sweep * 10},${H + 80}`}
            fill="url(#scanCone)"
          />
        </g>,
        "screen",
      );
    }
    case "heartbeatEcg": {
      // Glowing pulsing pink-red heart + live scrolling ECG monitor waveform (+20.000đ per beat!)
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 9.5), 4);
      const heartS = (0.92 + pulse * 0.32) * sz;
      const hx = focus.x - 10 * sz;
      const hy = focus.y + 18 * sz;
      const ecgPts: string[] = [];
      for (let i = 0; i <= 36; i++) {
        const u = i / 36;
        const px = hx - 210 * sz + u * 420 * sz;
        const ph = (u * 3 - t * 2.2) % 1;
        const p = ph < 0 ? ph + 1 : ph;
        let dy = 0;
        if (p > 0.42 && p < 0.48) dy = 14;
        else if (p >= 0.48 && p < 0.54) dy = -56;
        else if (p >= 0.54 && p < 0.60) dy = 26;
        else if (p >= 0.64 && p < 0.72) dy = -12;
        ecgPts.push(`${px.toFixed(1)},${(hy + dy * sz).toFixed(1)}`);
      }
      return svg(
        <g>
          <polyline points={ecgPts.join(" ")} fill="none" stroke="#ff4088" strokeWidth={11 * sz} strokeLinecap="round" strokeLinejoin="round" opacity={0.42} />
          <polyline points={ecgPts.join(" ")} fill="none" stroke="#ffe4f2" strokeWidth={4.5 * sz} strokeLinecap="round" strokeLinejoin="round" opacity={0.95} />
          <g transform={`translate(${hx} ${hy}) scale(${heartS})`}>
            <path
              d="M 0 26 C -42 -4 -42 -36 -18 -36 C -6 -36 0 -24 0 -18 C 0 -24 6 -36 18 -36 C 42 -36 42 -4 0 26 Z"
              fill="#ff2e7a"
              stroke="#ffffff"
              strokeWidth={4}
            />
            <circle cx={-12} cy={-20} r={5} fill="#ffd4e8" opacity={0.85} />
          </g>
        </g>,
        "screen",
      );
    }
    case "bubbles": {
      // Shimmering rising underwater bubbles + luminous ocean surface caustic shafts!
      return svg(
        <g>
          <defs>
            <linearGradient id="causticRay" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#a8f8ff" stopOpacity="0.34" />
              <stop offset="0.65" stopColor="#48d8f0" stopOpacity="0.10" />
              <stop offset="1" stopColor="#48d8f0" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((k) => {
            const bx = W * (0.12 + k * 0.20) + Math.sin(t * 0.9 + k * 1.7) * 55;
            return (
              <polygon
                key={`ray${k}`}
                points={`${bx - 35},-40 ${bx + 45},-40 ${bx + 210},${H * 0.85} ${bx - 120},${H * 0.85}`}
                fill="url(#causticRay)"
              />
            );
          })}
          {Array.from({ length: 38 }).map((_, i) => {
            const life = (t * (0.28 + R(i + 5) * 0.34) + R(i)) % 1;
            const x = ((R(i + 12) * W + Math.sin(t * 2.6 + i * 1.9) * 34) % W + W) % W;
            const y = H + 40 - life * (H + 90);
            const r = (6 + R(i + 23) * 18) * (0.7 + life * 0.45);
            return (
              <g key={`bub${i}`} opacity={0.78 * Math.sin(life * Math.PI)}>
                <circle cx={x} cy={y} r={r} fill="rgba(168,246,255,0.22)" stroke="#c8fbff" strokeWidth={2.5} />
                <circle cx={x - r * 0.32} cy={y - r * 0.32} r={r * 0.24} fill="#ffffff" opacity={0.9} />
              </g>
            );
          })}
        </g>,
        "screen",
      );
    }
    case "glowUp": {
      // Dazzling anime transformation sparkle halo + golden-pink diamond glints!
      const rot = t * 28;
      return svg(
        <g>
          <defs>
            <radialGradient id="glowUpHalo">
              <stop offset="0" stopColor="#fff8d0" stopOpacity="0.52" />
              <stop offset="0.45" stopColor="#ff9ae0" stopOpacity="0.24" />
              <stop offset="1" stopColor="#ff9ae0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx={focus.x} cy={focus.y} r={260 * sz} fill="url(#glowUpHalo)" opacity={0.75 + 0.2 * Math.sin(t * 6)} />
          {Array.from({ length: 16 }).map((_, i) => {
            const a = (i / 16) * Math.PI * 2 + rot * 0.015;
            const dist = (115 + (i % 3) * 70 + Math.sin(t * 4 + i) * 20) * sz;
            const sx = focus.x + Math.cos(a) * dist;
            const sy = focus.y + Math.sin(a) * dist * 0.85;
            const sc = (0.55 + 0.65 * Math.abs(Math.sin(t * 5.2 + i * 1.3))) * sz;
            const fill = i % 2 === 0 ? "#ffe858" : "#ff88d8";
            return (
              <path
                key={i}
                transform={`translate(${sx} ${sy}) scale(${sc})`}
                d="M 0 -24 L 6 -6 L 24 0 L 6 6 L 0 24 L -6 6 L -24 0 L -6 -6 Z"
                fill={fill}
                stroke="#ffffff"
                strokeWidth={2}
              />
            );
          })}
        </g>,
        "screen",
      );
    }
    case "redCross": {
      // v16 pure visual-first cutaway stamp (zero text boxes! pops cleanly over "no racing / no fighting" scenes)
      const pop = easeOutBack(clamp(age / 9, 0, 1));
      const r = Math.min(W, H) * 0.28;
      const cx = W * 0.5;
      const cy = H * 0.48;
      const pulse = 1 + 0.025 * Math.sin(t * 9);
      const sc = pop * pulse;
      return svg(
        <g transform={`translate(${cx} ${cy}) scale(${sc})`} opacity={clamp(age / 5, 0, 0.84)}>
          <circle r={r * 1.12} fill="rgba(220,38,38,0.08)" stroke="#ef4444" strokeWidth={16} />
          <path d={`M ${-r * 0.72} ${-r * 0.72} L ${r * 0.72} ${r * 0.72} M ${r * 0.72} ${-r * 0.72} L ${-r * 0.72} ${r * 0.72}`} stroke={INK} strokeWidth={32} strokeLinecap="round" />
          <path d={`M ${-r * 0.72} ${-r * 0.72} L ${r * 0.72} ${r * 0.72} M ${r * 0.72} ${-r * 0.72} L ${-r * 0.72} ${r * 0.72}`} stroke="#ef4444" strokeWidth={20} strokeLinecap="round" />
          <path d={`M ${-r * 0.62} ${-r * 0.62} L ${r * 0.62} ${r * 0.62}`} stroke="#fca5a5" strokeWidth={5} strokeLinecap="round" opacity={0.72} />
        </g>,
      );
    }
    case "metallicGlint": {
      // v16 refined specular star-glint flash (crisp & subtle, never blocks character faces)
      const pulse = 0.5 + 0.5 * Math.sin(t * 7.5);
      const sc = (0.42 + 0.32 * pulse) * sz;
      return svg(
        <g transform={`translate(${focus.x + 28 * sz} ${focus.y - 24 * sz}) rotate(${t * 18}) scale(${sc})`} opacity={0.78}>
          <circle r={24} fill="rgba(255,250,210,0.28)" />
          <path d="M 0 -54 L 6 -6 L 54 0 L 6 6 L 0 54 L -6 6 L -54 0 L -6 -6 Z" fill="#ffffff" stroke="#fde68a" strokeWidth={2.2} />
          <path d="M -24 -24 L 0 -5 L 24 -24 L 5 0 L 24 24 L 0 5 L -24 24 L -5 0 Z" fill="#fef9c3" opacity={0.75} />
        </g>,
        "screen",
      );
    }
    case "shake":
      return null;
    default: {
      const custom = CUSTOM_FX_REGISTRY[name];
      if (custom) {
        return svg(custom({ age, fps, focus, head, sz, seed, W, H }), CUSTOM_FX_BLEND[name]);
      }
      return null;
    }
  }
  void total;
  return null;
};

export const Fx: React.FC<{ shot: ResolvedShot; frame: number; fps: number; focus: Pt; head: Pt; zoom: number; format?: VideoFormat }> = ({ shot, frame, fps, focus, head, zoom, format = "9:16" }) => {
  const list: { name: FxName; at: number }[] = [
    ...shot.fx.map((n) => ({ name: n, at: 0 })),
    ...shot.beatsResolved.filter((b) => b.fx).map((b) => ({ name: b.fx as FxName, at: b.frame })),
  ];
  return (
    <>
      {list.map((f, i) => (frame >= f.at ? <OneFx key={i} name={f.name} age={frame - f.at} fps={fps} focus={focus} head={head} zoom={zoom} seed={i + shot.index} total={shot.duration} format={format} /> : null))}
    </>
  );
};
