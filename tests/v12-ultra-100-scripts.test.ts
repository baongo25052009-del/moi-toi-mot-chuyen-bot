import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { FX } from "../src/catalog";
import { StorySchema } from "../src/schema";
import { runZeroDumbChecks } from "../scripts/story-doctor";
import { auditLongForm } from "../scripts/whatif-studio";
import {
  ALL_100_EPISODES,
  CATEGORIES_10,
  episodeToStory,
  exportAll100Markdown,
  scoreViralTitle,
} from "../scripts/script-bank-100";

const ROOT = path.resolve(import.meta.dirname, "..");
const LOC_DIR = path.join(ROOT, "locations");

test("v12 asset scale: >= 102 locations, >= 38 open_world biomes, >= 264 3D objects, >= 48 VFX", () => {
  const locFiles = fs.readdirSync(LOC_DIR).filter((f) => f.endsWith(".json") && !f.startsWith("_"));
  const openWorlds = locFiles.filter((f) => f.startsWith("open_world_"));
  const objects = JSON.parse(fs.readFileSync(path.join(LOC_DIR, "_objects.json"), "utf8"));
  const objCount = Object.keys(objects).length;

  assert.ok(locFiles.length >= 102, `Expected >= 102 locations, got ${locFiles.length}`);
  assert.ok(openWorlds.length >= 38, `Expected >= 38 open_world biomes, got ${openWorlds.length}`);
  assert.ok(objCount >= 264, `Expected >= 264 3D objects, got ${objCount}`);
  assert.ok(FX.length >= 48, `Expected >= 48 VFX, got ${FX.length}`);

  for (const fx of ["heartbeatEcg", "bubbles", "glowUp"] as const) {
    assert.ok((FX as readonly string[]).includes(fx), `Missing v12 VFX: ${fx}`);
  }
  for (const biome of [
    "open_world_school_track",
    "open_world_carnival_ferris",
    "open_world_underwater_ocean",
    "open_world_cinema_multiverse",
    "open_world_elevator_13",
    "open_world_white_room_billion",
  ]) {
    assert.ok(locFiles.includes(`${biome}.json`), `Missing v12 viral biome: ${biome}`);
  }
});

test("v12 Title Quality Scorer rejects boring Muse AI titles and passes viral titles", () => {
  const bad1 = scoreViralTitle("Thang máy tầng 13");
  const bad2 = scoreViralTitle("Cả thành phố quên tên tôi");
  const mid1 = scoreViralTitle("Điện thoại người chết đổ chuông");
  const mid2 = scoreViralTitle("Shipper giao nhầm 200 triệu");

  assert.equal(bad1.passed, false, `Expected 'Thang máy tầng 13' to FAIL, got ${bad1.score}`);
  assert.ok(bad1.score < 50, `Expected 'Thang máy tầng 13' < 50, got ${bad1.score}`);
  assert.equal(bad2.passed, false, `Expected 'Cả thành phố quên tên tôi' to FAIL, got ${bad2.score}`);
  assert.ok(bad2.score < 55, `Expected 'Cả thành phố quên tên tôi' < 55, got ${bad2.score}`);
  assert.equal(mid1.passed, false, `Expected unupgraded phone title to need upgrade, got ${mid1.score}`);
  assert.equal(mid2.passed, false, `Expected unupgraded shipper title to need upgrade, got ${mid2.score}`);

  const good1 = scoreViralTitle("Sẽ Ra Sao Nếu Mỗi Nhịp Tim Đập Bạn Nhận +20.000đ Nhưng Đập Quá 160 Sẽ Dừng Lại?");
  const good2 = scoreViralTitle("Sẽ Ra Sao Nếu Shipper Giao Nhầm 200 Triệu Kèm Tờ Giấy Ghi 'Đừng Báo Công An'?");
  assert.equal(good1.passed, true);
  assert.ok(good1.score >= 90, `Expected good1 >= 90, got ${good1.score}`);
  assert.equal(good2.passed, true);
  assert.ok(good2.score >= 90, `Expected good2 >= 90, got ${good2.score}`);
});

test("v12 100-Scripts Bank: exactly 100 unique episodes E001..E100 across 10 categories, all high-CTR & < 10 min", () => {
  assert.equal(ALL_100_EPISODES.length, 100, `Expected exactly 100 scripts, got ${ALL_100_EPISODES.length}`);
  assert.equal(Object.keys(CATEGORIES_10).length, 10);

  const ids = new Set<string>();
  const titles = new Set<string>();
  const locFiles = new Set(fs.readdirSync(LOC_DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")));

  for (let i = 0; i < 100; i++) {
    const ep = ALL_100_EPISODES[i];
    const expectedId = `E${String(i + 1).padStart(3, "0")}`;
    assert.equal(ep.id, expectedId, `Index ${i} expected ID ${expectedId}, got ${ep.id}`);
    assert.ok(!ids.has(ep.id), `Duplicate ID ${ep.id}`);
    ids.add(ep.id);

    assert.ok(!titles.has(ep.title), `Duplicate title in ${ep.id}: ${ep.title}`);
    titles.add(ep.title);

    assert.ok(ep.targetMin > 5 && ep.targetMin < 10, `${ep.id} targetMin=${ep.targetMin} must be strictly < 10`);

    // Every single title in the 100-script bank MUST pass viral CTR scoring!
    const score = scoreViralTitle(ep.title);
    assert.ok(
      score.score >= 75,
      `${ep.id} title scored ${score.score}/100 (< 75): "${ep.title}" — fixes: ${score.fixes.join("; ")}`,
    );

    // Every single referenced biome MUST exist in locations/
    for (const biome of ep.biomes) {
      assert.ok(locFiles.has(biome), `${ep.id} references nonexistent 3D biome '${biome}'`);
    }
  }
});

test("v12 1-Click Exporter: ALL 100 episodes export cleanly to valid 16:9 StorySchema with ZERO dumb bugs & ZERO motionRisk", () => {
  for (const ep of ALL_100_EPISODES) {
    const story = episodeToStory(ep);
    assert.equal(story.format, "16:9", `${ep.id} must export as 16:9`);
    assert.equal(story.shots.length, 6, `${ep.id} must have 6 structured acts`);
    assert.ok(story.thumbnail, `${ep.id} must include thumbnail blueprint`);
    assert.ok(story.shots[5].ctaOverlay, `${ep.id} final shot must include ctaOverlay`);

    const dumb = runZeroDumbChecks(story);
    assert.equal(
      dumb.errors.length,
      0,
      `${ep.id} ("${ep.title}") has Zero-Dumb-Bug errors:\n${dumb.errors.join("\n")}`,
    );
    assert.equal(
      dumb.motionRisk.length,
      0,
      `${ep.id} has motionRisk warnings:\n${dumb.motionRisk.join("\n")}`,
    );
  }
});

test("v12 Markdown Catalog covers all 100 episodes and flagship showcase passes Schema + Zero-Dumb + Long-Form Audit", () => {
  const md = exportAll100Markdown();
  assert.ok(md.includes("### E001."), "Catalog missing E001");
  assert.ok(md.includes("### E050."), "Catalog missing E050");
  assert.ok(md.includes("### E061."), "Catalog missing E061");
  assert.ok(md.includes("### E100."), "Catalog missing E100");

  const showcasePath = path.join(ROOT, "stories/v12-ultra-graphics-showcase-16x9.json");
  const showcase = StorySchema.parse(JSON.parse(fs.readFileSync(showcasePath, "utf8")));
  assert.equal(showcase.format, "16:9");
  assert.ok(showcase.shots.some((s) => !!s.thoughtBubble), "Showcase must exercise thoughtBubble");
  assert.ok(showcase.shots.some((s) => !!s.ctaOverlay), "Showcase must exercise ctaOverlay");
  assert.ok(showcase.shots.some((s) => s.fx.includes("heartbeatEcg")), "Showcase must exercise heartbeatEcg");
  assert.ok(showcase.shots.some((s) => s.fx.includes("bubbles")), "Showcase must exercise bubbles");
  assert.ok(showcase.shots.some((s) => s.fx.includes("glowUp")), "Showcase must exercise glowUp");

  const dumb = runZeroDumbChecks(showcase);
  assert.equal(dumb.errors.length, 0, `Showcase dumb errors: ${dumb.errors.join("\n")}`);
  assert.equal(dumb.warnings.length, 0, `Showcase dumb warnings: ${dumb.warnings.join("\n")}`);
  assert.equal(dumb.motionRisk.length, 0, `Showcase motionRisk: ${dumb.motionRisk.join("\n")}`);

  const audit = auditLongForm(showcase);
  assert.ok(audit.score >= 85, `Expected showcase long-form score >= 85, got ${audit.score}`);
});
