import test from "node:test";
import assert from "node:assert/strict";
import { ensureUniqueCast, buildDirectorPrompt } from "../scripts/autopilot/zero-cost-agent";

test("v53 ensureUniqueCast eliminates duplicate hair/outfit/color between co-stars", () => {
  const cloned = {
    a: { name: "Nam", hair: "pompadour", outfit: "cardigan", color: "#0f766e" },
    b: { name: "Khang", hair: "pompadour", outfit: "cardigan", color: "#0f766e" },
    c: { name: "An", hair: "pompadour", outfit: "cardigan", color: "#0f766e" },
  };
  const fixed = ensureUniqueCast(cloned, "tap-test-1", new Set());
  const hairs = new Set(Object.values(fixed).map((c) => c.hair));
  const outfits = new Set(Object.values(fixed).map((c) => c.outfit));
  const colors = new Set(Object.values(fixed).map((c) => String(c.color).toLowerCase()));
  assert.equal(hairs.size, 3, "Every co-star must have distinct hair");
  assert.equal(outfits.size, 3, "Every co-star must have distinct outfit");
  assert.equal(colors.size, 3, "Every co-star must have distinct primary color");
});

test("v53 ensureUniqueCast avoids recently used (hair|outfit) combos across 6 consecutive episodes", () => {
  const recent = new Set<string>(["pompadour|cardigan", "pompadour|streetHoodie"]);
  for (let i = 0; i < 6; i++) {
    const out = ensureUniqueCast(
      {
        lead: { name: `Lead${i}`, hair: "pompadour", outfit: "cardigan", color: "#0f766e" },
        rival: { name: `Rival${i}`, hair: "pompadour", outfit: "streetHoodie", color: "#dc2626" },
      },
      `episode-unique-${i}`,
      recent,
    );
    for (const ch of Object.values(out)) {
      const sig = `${ch.hair}|${ch.outfit}`;
      assert.equal(recent.has(sig), false, `Episode ${i} recycled ${sig}`);
      recent.add(sig);
    }
  }
  assert.equal(recent.size, 14, "2 seeded + 12 brand-new unique character signatures");
});

test("v53 buildDirectorPrompt hides recently used locations and includes cast ban list", () => {
  const prompt = buildDirectorPrompt("clever_trick", [], undefined, undefined, [
    "open_world_livingroom",
    "open_world_cyber_lab",
    "open_world_spaceport",
    "open_world_detective_office",
  ]);
  assert.match(prompt, /CẤM 2 nhân vật trùng tóc, trùng áo, trùng màu chính/);
  assert.match(prompt, /Tổ hợp đã dùng gần đây/);
  assert.doesNotMatch(prompt, /"thief":\{"name":"Tên trộm"/);
  const allowedLine = prompt.split("\n").find((l) => l.includes("CHỈ chọn trong danh sách phù hợp")) ?? "";
  assert.equal(allowedLine.includes("open_world_livingroom"), false, "Stale location must be excluded from primary allowed list");
  assert.equal(allowedLine.includes("open_world_spaceport"), false, "Stale location must be excluded from primary allowed list");
});
