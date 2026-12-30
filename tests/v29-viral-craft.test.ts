import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { minJerk, hitCurve } from "../src/theme";
import { Character } from "../src/character/Character";
import { LIGHTS } from "../src/location3d/lights";
import { PRIORITY_GEMINI_MODELS } from "../scripts/autopilot/gemini-free";
import {
  GENRE_LOCATIONS,
  buildFallbackShortFromBank,
  stripTrailingSpokenCta,
} from "../scripts/autopilot/zero-cost-agent";
import { ALL_100_EPISODES } from "../scripts/script-bank-100";
import type { Character as CharDef } from "../src/schema";

test("v29 #1: Ricks Clips minJerk bell curve & hitCurve anticipation->overshoot->settle timing", () => {
  assert.equal(minJerk(0), 0);
  assert.equal(minJerk(0.5), 0.5);
  assert.equal(minJerk(1), 1);
  // Bell velocity peaks in the middle and eases near edges
  const vEdge = minJerk(0.1) - minJerk(0.0);
  const vMid = minJerk(0.55) - minJerk(0.45);
  assert.ok(vMid > vEdge * 2, `expected smooth bell mid-speed (${vMid}) >> edge speed (${vEdge})`);

  // hitCurve pulls back (anticipation < 0), overshoots (> 1), and settles to 1
  assert.ok(hitCurve(1) < 0, "hitCurve frame 1 should pull back in anticipation");
  assert.ok(hitCurve(4.4) > 1.05, "hitCurve right after snap should overshoot > 1.05");
  assert.equal(hitCurve(30), 1, "hitCurve must settle cleanly at 1");
});

test("v29 #2: Character renders luminous face with Ricks Clips fixed specular shine and turtle recoil without NaN", () => {
  const ch: CharDef = {
    name: "Nam",
    color: "#2563eb",
    outfit: "hoodie",
    hair: "spiky",
    hairColor: "#1e293b",
    hat: "none",
    skin: "#ffffff",
    build: "normal",
    glasses: "none",
    lashes: false,
    mustache: false,
    beard: false,
    badge: false,
  };
  const svg = renderToStaticMarkup(
    React.createElement(
      "svg",
      null,
      React.createElement(Character, {
        id: "nam",
        ch,
        pose: "jawDrop",
        prevPose: "stand",
        poseT: 0.4,
        expression: "shocked",
        exprAge: 4,
        facing: "right",
        t: 1.2,
        frame: 36,
        talking: false,
        walking: 0,
      }),
    ),
  );
  assert.ok(!svg.includes("NaN"), "Character SVG must have zero NaN");
  assert.ok(svg.includes('opacity="0.28"'), "Character head must render soft painted cel shadow crescent");
  assert.ok(svg.includes("#f6cfa6") || svg.includes("#ffe6c8") || svg.includes("#f5c99c") || svg.includes("#ffe4c4") || svg.includes("#ffdeb8"), "Default #ffffff skin must render warm illustrated peach-cream skin");
  // Balanced cyberpunk lighting must never wash walls magenta (green must stay strong relative to red rim)
  assert.ok(LIGHTS.cyberpunk.lit[1] >= 1.0, "cyberpunk green channel must stay balanced to avoid purple wall wash");
});

test("v29 #3: Full smart Gemini Flash/Pro models outrank Flash-Lite and desert 'stadium' is removed from GENRE_LOCATIONS", () => {
  const idx25 = PRIORITY_GEMINI_MODELS.indexOf("gemini-2.5-flash");
  const idxLite = PRIORITY_GEMINI_MODELS.indexOf("gemini-flash-lite-latest");
  assert.ok(idx25 > 0 && idx25 < idxLite, "gemini-2.5-flash must run before gemini-flash-lite-latest");
  for (const [genre, locs] of Object.entries(GENRE_LOCATIONS)) {
    assert.equal(locs.includes("stadium"), false, `misnamed desert 'stadium' must not appear in ${genre}`);
  }
});

test("v29 #4: Fallback bank director builds role-matched cast, clean cinema palettes, real props, chain reactions & strips ALL spoken CTAs", () => {
  // Spoken CTA stripping covers real failing patterns from E051 & E079
  assert.equal(
    stripTrailingSpokenCta("Cánh cửa bật mở trong pháo giấy rực rỡ! Bạn thuộc phe IQ 1000 (A) hay EQ 1000 (B)? Tranh luận bên dưới nhé!"),
    "Cánh cửa bật mở trong pháo giấy rực rỡ!",
  );
  assert.equal(
    stripTrailingSpokenCta("Tư duy biến nguy thành cơ ở thời đại nào cũng thắng lớn! Nếu xuyên về cổ đại, bạn sẽ mở quán món gì để làm giàu?"),
    "Tư duy biến nguy thành cơ ở thời đại nào cũng thắng lớn!",
  );

  // E051 mentions "cô bạn áo vàng" -> cast must actually wear yellow & have female ponytail/lashes, zero purple cyberpunk/neon, zero spoken CTA!
  const e051 = ALL_100_EPISODES.find((e) => e.id === "E051");
  assert.ok(e051, "E051 should exist in script-bank-100");
  const st51 = buildFallbackShortFromBank(e051);
  const sec51 = Object.entries(st51.cast).find(([k]) => k !== "ban")?.[1];
  assert.ok(sec51, "E051 must have a secondary cast member");
  assert.equal(sec51.color, "#f59e0b", "E051 'cô bạn áo vàng' must wear yellow #f59e0b");
  assert.equal(sec51.lashes, true, "E051 'cô bạn áo vàng' must have female lashes");
  assert.ok(st51.shots.every((s) => s.light !== "cyberpunk" && s.grade !== "neon"), "E051 must use warm cinema palettes, not purple cyberpunk/neon");
  assert.ok(!/tranh luận bên dưới|thuộc phe/i.test(st51.shots[st51.shots.length - 1].say), "E051 final shot must strip spoken CTA");
  assert.ok(st51.shots.some((s) => (s.props?.length ?? 0) > 0), "E051 must stage real story-matched props");
  assert.ok(new Set(st51.shots.map((s) => s.framing)).size >= 3, "E051 must alternate >= 3 framings");

  // E079 mentions "Hoàng Thượng" & trà sữa -> emperor cast, zero American money FX spam, real cup prop!
  const e079 = ALL_100_EPISODES.find((e) => e.id === "E079");
  assert.ok(e079, "E079 should exist in script-bank-100");
  const st79 = buildFallbackShortFromBank(e079);
  const sec79 = Object.entries(st79.cast).find(([k]) => k !== "ban")?.[1];
  assert.equal(sec79?.hat, "crown", "E079 'Hoàng Thượng' must wear a crown");
  assert.ok(st79.shots.every((s) => !s.fx.includes("comicBam")), "E079 must strip comicBam sticker clutter");
  assert.ok(st79.shots.some((s) => s.props.some((p) => p.type === "cup") || s.actors.some((a) => a.holding === "cup")), "E079 must stage real cup prop (held or on table) for milk tea shots");
  assert.ok(!/mở quán món gì/i.test(st79.shots[st79.shots.length - 1].say), "E079 final shot must strip spoken CTA");
});
