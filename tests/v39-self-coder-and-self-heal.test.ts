import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { StorySchema } from "../src/schema";
import { healObjectsGlbBulbs, healStoryObject } from "../scripts/autopilot/self-heal-video";
import { applyVerifiedPatches, isAllowedPatchPath, scanCodeSafety } from "../scripts/autopilot/self-coder";

const REPO = path.resolve(import.meta.dirname, "..");

test("v39 #1: self-heal-video repairs flawed stories across multiple passes (crowd, prop continuity, NFC, Vietnamese labels, rate, tracking, camAngle, silenceDrop, orphan teleport)", () => {
  const broken = StorySchema.parse({
    title: "Tên Trộm Vali Thử Nghiệm Tự Sửa Sạn",
    voice: "Ngọc Huyền",
    rate: "+18%",
    cleanMode: false,
    burnCaptions: false,
    cast: {
      thief: { name: "Tên trộm", color: "#dc2626", outfit: "streetHoodie", hair: "wolfCut" },
      cop: { name: "Cảnh sát", color: "#1d4ed8", outfit: "policeVn", hair: "short" },
    },
    shots: [
      {
        say: "Tên trộm ôm chiếc vali bạc lao vào giải chạy marathon đông nghẹt!",
        location: "open_world_marathon_city",
        camAngle: "eye",
        actors: [{ id: "thief", x: 0.35, z: 0.65, pose: "sprintRace", holding: "moneybag", holdingLabel: "TOP SECRET" }],
        props: [{ id: "sign1", type: "sign", x: 0.6, z: 0.5, label: "DO NOT PRESS" }],
      },
      {
        say: "Hắn bứt tốc như tên lửa qua hàng nghìn khán giả cổ động!",
        location: "open_world_marathon_city",
        camAngle: "eye",
        camera: "static",
        actors: [{ id: "thief", x: 0.25, z: 0.65, moveTo: 0.85, pose: "sprintRace", holding: "bag" }],
      },
      {
        say: "Hắn vẫn ôm chiếc vali bạc cười khoái chí.",
        location: "open_world_hoian_lantern_river", // orphan teleport without travel words!
        camAngle: "eye",
        actors: [{ id: "thief", x: 0.5, z: 0.65, pose: "stand", holding: "briefcase" }],
      },
      {
        say: "Cuối cùng hắn bỏ xa mọi đối thủ trên đường đua.",
        location: "open_world_marathon_city",
        camAngle: "eye",
        actors: [{ id: "thief", x: 0.4, z: 0.65, pose: "stand", holding: "briefcase" }],
      },
      {
        say: "Viên cảnh sát trợn mắt đứng hình.",
        location: "open_world_marathon_city",
        camAngle: "eye",
        actors: [{ id: "cop", x: 0.5, z: 0.65, pose: "stand" }],
      },
      {
        say: "Hắn trả lại vali và nhận luôn cúp vô địch!",
        location: "open_world_marathon_city",
        camAngle: "eye",
        actors: [{ id: "thief", x: 0.5, z: 0.65, pose: "cheer", holding: "briefcase" }],
      },
    ],
  });

  const { story: healed, actions } = healStoryObject(broken);
  assert.ok(actions.length >= 9, `expected >= 9 auto-repairs, got ${actions.length}`);
  assert.equal(healed.burnCaptions, true);
  assert.equal(healed.rate, "+0%");
  assert.equal(healed.cleanMode, true);
  assert.equal(healed.shots[0].actors[0].holding, "briefcase", "moneybag must auto-heal to briefcase");
  assert.equal(healed.shots[1].actors[0].holding, "briefcase", "bag must auto-heal to briefcase");
  assert.equal(healed.shots[0].actors[0].holdingLabel, "TUYỆT MẬT");
  assert.equal(healed.shots[0].props[0].label, "ĐỪNG BẤM");
  assert.ok(healed.shots[0].crowd && healed.shots[1].crowd, "marathon/crowd shots must auto-inject crowd");
  assert.equal(healed.shots[1].camera, "tracking", "sprint shot must auto-upgrade static -> tracking");
  assert.equal(healed.shots[2].location, "open_world_marathon_city", "orphan teleport must heal back to dominant city");
  assert.ok(healed.shots.some((s) => s.silenceDrop === true), "must auto-enable pre-twist silenceDrop");

  // Re-running healer on an already-healed story must converge cleanly (0 new repairs!)
  const second = healStoryObject(healed);
  assert.equal(second.actions.length, 0, `healer must converge cleanly, got leftover: ${JSON.stringify(second.actions)}`);
});

test("v39 #2: healObjectsGlbBulbs detects and aligns a deliberately shifted GLB lamp bulb to exact 0.000mm center", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "v39_glb_heal_"));
  try {
    const tmpObj = path.join(tmp, "_objects.json");
    const orig = JSON.parse(fs.readFileSync(path.join(REPO, "locations", "_objects.json"), "utf8"));
    const lampBall = orig.streetlamp_pro_glb.parts.find((p: { glow?: boolean }) => p.glow);
    lampBall.at = [0, 4.97, 0.96]; // deliberately reintroduce v37 double-bulb bug!
    fs.writeFileSync(tmpObj, JSON.stringify(orig, null, 2), "utf8");

    const rep = healObjectsGlbBulbs(tmpObj, true);
    assert.equal(rep.changed, true, "must detect and repair misaligned streetlamp bulb");
    const fixed = JSON.parse(fs.readFileSync(tmpObj, "utf8"));
    const fixedBall = fixed.streetlamp_pro_glb.parts.find((p: { glow?: boolean }) => p.glow);
    assert.deepEqual(fixedBall.at, [0, 5, 0.46], "must align bulb exactly to normalized GLB coordinates [0, 5.0, 0.46]");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("v39 #3: self-coder enforces allowlist, blocks unsafe code, and atomically rolls back failing patches", () => {
  assert.equal(isAllowedPatchPath("src/extensions/custom-fx.tsx"), true);
  assert.equal(isAllowedPatchPath("scripts/blender/auto_lantern.py"), true);
  assert.equal(isAllowedPatchPath(".github/workflows/daily-youtube-autopilot.yml"), false, "must never allow touching CI workflows");
  assert.equal(isAllowedPatchPath("../evil.ts"), false, "must reject path traversal");

  assert.ok(scanCodeSafety("src/extensions/fx_bad.tsx", "const x = Math.random();").length > 0, "must block Math.random()");
  assert.ok(scanCodeSafety("src/extensions/fx_bad.tsx", "eval('1+1')").length > 0, "must block eval()");
  assert.ok(scanCodeSafety("src/extensions/fx_bad.tsx", "const k = process.env.GEMINI_API_KEY;").length > 0, "must block env access");
  assert.equal(scanCodeSafety("src/extensions/fx_good.tsx", "export const ok = (t: number) => Math.sin(t);").length, 0);

  // Verify atomic rollback when verification gate rejects a created file
  const probeFile = "src/extensions/v39_rollback_probe.tsx";
  const absProbe = path.join(REPO, probeFile);
  const res = applyVerifiedPatches(
    [{ file: probeFile, mode: "create", replacement: "export const bad = 1;" }],
    () => ({ ok: false, error: "simulated tsc failure" }),
  );
  assert.equal(res.ok, false);
  assert.equal(fs.existsSync(absProbe), false, "failed patch MUST roll back atomically leaving zero stray files");
});

test("v39 #4: All 3 CI workflows and evolution-agent wire self-healing, Anti-Flaw Shield, and self-training loop", () => {
  const evo = fs.readFileSync(path.join(REPO, "scripts/autopilot/evolution-agent.ts"), "utf8");
  assert.match(evo, /mode === "heal"/, "evolution-agent must support --mode=heal");
  assert.match(evo, /runSelfCoderLoop/, "evolution-agent must invoke multi-file self-coder");

  const rdWf = fs.readFileSync(path.join(REPO, ".github/workflows/autonomous-rd-evolution.yml"), "utf8");
  assert.match(rdWf, /- heal/, "R&D workflow must expose heal mode");
  assert.match(rdWf, /self-heal-video\.ts --heal-assets --write/);
  assert.match(rdWf, /state\/self-heal-log\.json/);

  const renderWf = fs.readFileSync(path.join(REPO, ".github/workflows/render-v25-qa.yml"), "utf8");
  assert.match(renderWf, /self-heal-video\.ts "\$STORY_PATH" --write/);

  const autoWf = fs.readFileSync(path.join(REPO, ".github/workflows/daily-youtube-autopilot.yml"), "utf8");
  assert.match(autoWf, /self-heal-video\.ts --heal-assets --write/);
  assert.match(autoWf, /self-train\.ts out/);
  assert.match(autoWf, /agent-training-memory\.json/);
});
