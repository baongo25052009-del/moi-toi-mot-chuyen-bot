import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { POSES } from "../src/catalog";
import { POSE_DEFS, LOCOMOTION_BREAK_POSES } from "../src/character/poses";
import { rightHand } from "../src/location3d/aim";
import { propMoveAt, propMoveAt3D, actorMoveAt } from "../src/scene/propMoves";
import { resolveActors } from "../src/scene/actorState";
import { StorySchema, type ResolvedShot } from "../src/schema";
import { WhatIfHud } from "../src/fx/WhatIfHud";

test("v14 physical action poses (+8 -> 119 total) exist and animate continuously over time", () => {
  const added = ["floatZeroG", "swim", "climb", "dig", "chop", "flySuper", "treadWater", "pressButton"] as const;
  assert.ok(POSES.length >= 119, `expected >= 119 poses, got ${POSES.length}`);
  for (const pose of added) {
    assert.ok((POSES as readonly string[]).includes(pose), `missing pose ${pose}`);
    assert.ok(POSE_DEFS[pose], `missing POSE_DEFS.${pose}`);
    const samples = [0.0, 0.22, 0.45, 0.7].map((t) => rightHand({ pose, t, seed: 1, facing: "right" }));
    let moved = 0;
    for (let i = 0; i < samples.length; i++) {
      for (let j = i + 1; j < samples.length; j++) {
        const d =
          Math.hypot(samples[i].hand[0] - samples[j].hand[0], samples[i].hand[1] - samples[j].hand[1]) +
          Math.hypot(samples[i].leftRaw[0] - samples[j].leftRaw[0], samples[i].leftRaw[1] - samples[j].leftRaw[1]);
        if (d > moved) moved = d;
      }
    }
    assert.ok(moved > 4, `pose ${pose} should visibly animate across time (delta=${moved.toFixed(2)})`);
  }
  for (const p of ["floatZeroG", "swim", "climb", "flySuper", "treadWater"] as const) {
    assert.ok(LOCOMOTION_BREAK_POSES.has(p), `${p} should break seated posture`);
  }
});

test("v14 propMoveAt3D interpolates z & opacity while propMoveAt preserves 4-field contract", () => {
  const keys = [
    { at: 0, x: -0.2, y: 0, z: 0, opacity: 1, rotate: 0 },
    { at: 2, x: 0.4, y: 120, z: 0.3, opacity: 0.2, rotate: 40 },
  ];
  const m3 = propMoveAt3D(keys, 1);
  assert.ok(Math.abs(m3.dx - 0.1) < 1e-6);
  assert.ok(Math.abs(m3.dy - 60) < 1e-6);
  assert.ok(Math.abs(m3.dz - 0.15) < 1e-6);
  assert.ok(Math.abs(m3.opacity - 0.6) < 1e-6);
  assert.deepEqual(Object.keys(propMoveAt(keys, 1)).sort(), ["dx", "dy", "rot", "scaleMul"]);
});

test("v14 actorMoveAt & resolveActors drive 3D XYZ, rotation, zero-G float, and lockstep rideProp", () => {
  const shot = StorySchema.parse({
    title: "v14 Choreography Test",
    format: "16:9",
    cleanMode: true,
    cast: {
      hero: { color: "#2d7ce6", outfit: "hoodie", hair: "messy", hairColor: "#222222", skin: "#ffffff" },
    },
    shots: [
      {
        say: "Test actor flying and riding a moving car.",
        location: "open_world_city",
        props: [
          {
            type: "car",
            x: 0.2,
            z: 0.5,
            showAt: 0,
            hideAt: 5,
            tiltZ: -8,
            moves: [
              { at: 0, x: 0, y: 0, z: 0 },
              { at: 2, x: 0.4, y: 100, z: 0.2, rotate: 12 },
            ],
          },
        ],
        actors: [
          {
            id: "hero",
            x: 0.2,
            z: 0.5,
            pose: "drive",
            rideProp: 0,
            float: true,
          },
          {
            id: "hero",
            x: 0.3,
            z: 0.3,
            pose: "floatZeroG",
            moves: [
              { at: 0, x: 0.3, y: 0, z: 0.3, rotate: 0, facing: "right" },
              { at: 2, x: 0.7, y: 240, z: 0.7, rotate: -45, facing: "left" },
            ],
          },
        ],
        worldFx: {
          flood: { fromY: -0.2, toY: 1.6, at: 0.5, duration: 3, color: "#1b78a8" },
          zeroG: { at: 1.0, lift: 2.0, spin: 20 },
          blackoutAt: 2.5,
          quake: { at: 0.2, intensity: 0.15 },
          skyEvent: "aurora",
          hideParts: [{ match: "car", at: 3.0 }],
        },
      },
    ],
  }).shots[0];

  const resolved: ResolvedShot = { ...shot, index: 0, from: 0, duration: 120, words: [], setups: [0], beatsResolved: [] };
  const s0 = resolveActors(resolved, { horizon: 1000 }, 0, 120, 30);
  const s1 = resolveActors(resolved, { horizon: 1000 }, 30, 120, 30); // t=1.0s
  const s2 = resolveActors(resolved, { horizon: 1000 }, 60, 120, 30); // t=2.0s

  // Actor 0 rides prop 0 in lockstep (+0.4 x, +100 y, +0.2 z at t=2s)
  assert.ok(s2[0].x > s0[0].x + 300, "rideProp should carry actor horizontally");
  assert.ok(s2[0].zPos > s0[0].zPos + 0.15, "rideProp should carry actor in depth Z");
  assert.ok(s2[0].yOff < s0[0].yOff - 50, "rideProp + float should lift actor upward");

  // Actor 1 follows 3D trajectory (x, y, z, rotate, facing)
  const mid = actorMoveAt(resolved.actors[1].moves, { x: 0.3, y: 0, z: 0.3, rotate: 0, facing: "right" }, 1.0);
  assert.ok(Math.abs(mid.x - 0.5) < 1e-6);
  assert.ok(Math.abs(mid.y - 120) < 1e-6);
  assert.ok(Math.abs(mid.z - 0.5) < 1e-6);
  assert.ok(Math.abs(mid.rot - -22.5) < 1e-6);
  assert.equal(s2[1].facing, "left");
  assert.equal(s1[1].walking, 0, "airborne floatZeroG actor must not play ground walk cycle");
});

test("v14 cleanMode suppresses all WhatIfHud floating overlays cleanly", () => {
  const shot = StorySchema.parse({
    title: "Clean Visual Mode",
    format: "16:9",
    cleanMode: true,
    cast: { hero: { color: "#2d7ce6" } },
    shots: [{
      say: "No floating boxes.",
      chapter: { badge: "00:00", title: "SHOULD NOT RENDER" },
      callout: { text: "NO CALLOUT" },
      ctaOverlay: { text: "NO CTA" },
      actors: [{ id: "hero" }],
    }],
  }).shots[0];
  const resolved: ResolvedShot = { ...shot, index: 0, from: 0, duration: 90, words: [], setups: [0], beatsResolved: [] };
  const htmlClean = renderToStaticMarkup(React.createElement(WhatIfHud, { shot: resolved, frame: 30, fps: 30, format: "16:9", cleanMode: true }));
  const htmlNormal = renderToStaticMarkup(React.createElement(WhatIfHud, { shot: resolved, frame: 30, fps: 30, format: "16:9", cleanMode: false }));
  assert.equal(htmlClean, "");
  assert.ok(htmlNormal.includes("SHOULD NOT RENDER"));
});
