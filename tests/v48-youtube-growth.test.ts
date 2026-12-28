import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { StorySchema } from "../src/schema";
import { ffmpegPath } from "../scripts/qa/ff";
import {
  buildGrowthMetadata,
  buildHeroThumbnails,
  evaluateTitleAbTest,
  extractDynamicTags,
  upgradeOwnerComment,
} from "../scripts/autopilot/youtube-growth";
import { buildUploadMetadata } from "../scripts/autopilot/zero-cost-agent";
import { runAntiFlawShield } from "../scripts/qa/anti-flaw-shield";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

const sampleStory = StorySchema.parse({
  title: "Bức Ảnh Trăng Xanh Ẩn Giấu Chi Tiết Kỳ Lạ Nào? #shorts",
  format: "9:16",
  voice: "Ngọc Huyền",
  rate: "+0%",
  music: "mystery",
  seriesTag: "Bí Ẩn Khoa Học",
  cleanMode: true,
  burnCaptions: true,
  loopBack: true,
  cast: {
    host: { name: "Nhà nghiên cứu", color: "#2563eb", skin: "#f0c8a0", hair: "short" },
  },
  shots: [
    {
      say: "Trong bức ảnh chụp mặt trăng xanh từ tàu vũ trụ năm 1968, một chi tiết nhỏ bị bỏ quên suốt 58 năm.",
      location: "open_world_spaceport",
      actors: [{ id: "host", x: 0, z: 0, pose: "point", expression: "shocked" }],
      framing: "medium",
      camera: "pushIn",
      light: "apollo_blue_moon",
    },
    {
      say: "Và khi phóng to gấp mười lần, không ai tin nổi thứ đang lấp ló ngay mép đường chân trời.",
      location: "open_world_spaceport",
      actors: [{ id: "host", x: 0, z: 0, pose: "talk", expression: "neutral" }],
      framing: "wide",
      camera: "arcRight",
      light: "apollo_blue_moon",
    },
  ],
});

test("v48 extractDynamicTags extracts topic-specific Vietnamese tags + trend overlap within YouTube 500-char limit", () => {
  const tags = extractDynamicTags(
    "Bức Ảnh Trăng Xanh Ẩn Giấu Chi Tiết Kỳ Lạ",
    sampleStory.shots[0].say,
    "science_mystery",
    ["AI phát hiện chi tiết bị bỏ qua 58 năm trong ảnh Apollo 8", "Thời tiết hôm nay nắng đẹp"],
  );
  assert.ok(tags.length >= 8, `Expected >= 8 dynamic tags, got ${tags.length}`);
  assert.ok(tags.some((t) => /trăng xanh|bức ảnh/i.test(t)), "Should include topic-specific phrase");
  assert.ok(tags.some((t) => /apollo/i.test(t)), "Should merge overlapping science trend");
  assert.ok(!tags.some((t) => /thời tiết/i.test(t)), "Must NOT inject unrelated trend spam");
  const totalChars = tags.join(",").length;
  assert.ok(totalChars <= 450, `Tag byte budget exceeded: ${totalChars}`);
});

test("v48 buildGrowthMetadata outputs binge playlist link, subscribe CTA, 3-4 crisp hashtags, and no URL in comment", () => {
  const meta = buildGrowthMetadata(
    sampleStory,
    "science_mystery",
    "Xem chi tiết này hay quá https://spam.example.com",
    { whatif: "PLRQ_J2MbCpG4", shorts: "PLZUvwKMGd7mQ" },
    { trendTitles: ["AI phát hiện chi tiết bị bỏ qua 58 năm trong ảnh Apollo 8"], publishSlotsVN: ["11:15", "20:30"] },
  );
  assert.ok(meta.description.includes("playlist?list=PLRQ_J2MbCpG4"), "Must link topic playlist for binge watch sessions");
  assert.ok(meta.description.includes("sub_confirmation=1"), "Must include 1-tap subscribe CTA");
  assert.ok(meta.description.includes("11:15 & 20:30"), "Must state daily VN schedule");
  assert.ok(!meta.description.includes("spam.example.com"), "Must strip raw URLs from owner comment");
  assert.ok(meta.hashtags.length >= 3 && meta.hashtags.length <= 4, `Expected 3-4 focused hashtags, got ${meta.hashtags.length}`);
  assert.deepEqual(meta.playlistIds, ["PLRQ_J2MbCpG4", "PLZUvwKMGd7mQ"]);

  const compat = buildUploadMetadata(sampleStory, "science_mystery", "Nhìn kỹ bức ảnh xem sao!", {
    whatif: "PLRQ_J2MbCpG4",
    shorts: "PLZUvwKMGd7mQ",
  });
  assert.ok(compat.description.includes("playlist?list=PLRQ_J2MbCpG4"));
  assert.ok(compat.tags.length >= 8);
});

test("v48 upgradeOwnerComment sharpens bland comments into replay + A/B prompts and strips URLs", () => {
  const out = upgradeOwnerComment("Câu chuyện rất hay https://bad.link", "horror");
  assert.ok(!out.includes("https://"), "Must remove URLs from YouTube comments");
  assert.ok(/0:01|giây|A|B|\?/.test(out), `Comment should invite replay or A/B debate: ${out}`);
});

test("v48 evaluateTitleAbTest respects 24h warmup, protects winners, rotates A -> B -> C conservatively", () => {
  const t0 = Date.UTC(2026, 11, 25, 4, 15, 0);
  const base = {
    videoId: "abc12345",
    title: "Tiêu đề A #shorts",
    titleVariants: ["Tiêu đề A", "Tiêu đề B gây tò mò hơn", "Tiêu đề C cực gắt"] as [string, string, string],
    activeTitleIndex: 0,
    abStatus: "testing_a" as const,
    publishedAt: new Date(t0).toISOString(),
  };

  // < 24h: never touch
  const young = evaluateTitleAbTest(base, 120, 1200, t0 + 10 * 3_600_000);
  assert.equal(young.action, "keep");

  // >= 24h & strong breakout views (> 1800): lock winning title
  const win = evaluateTitleAbTest(base, 1950, 1200, t0 + 30 * 3_600_000);
  assert.equal(win.action, "mark_winning");
  assert.equal(win.nextStatus, "winning");

  // >= 24h & weak views: swap A -> B
  const toB = evaluateTitleAbTest(base, 220, 1200, t0 + 26 * 3_600_000);
  assert.equal(toB.action, "swap_title");
  assert.equal(toB.nextIndex, 1);
  assert.equal(toB.nextStatus, "testing_b");
  assert.ok(toB.nextTitle?.includes("Tiêu đề B"));

  // >= 36h after B & still weak: swap B -> C
  const afterB = {
    ...base,
    title: toB.nextTitle!,
    activeTitleIndex: 1,
    abStatus: "testing_b" as const,
    titleChanges: [{ at: new Date(t0 + 26 * 3_600_000).toISOString(), fromTitle: base.title, toTitle: toB.nextTitle!, reason: "weak", viewsAtChange: 220 }],
  };
  const toC = evaluateTitleAbTest(afterB, 240, 1200, t0 + 66 * 3_600_000);
  assert.equal(toC.action, "swap_title");
  assert.equal(toC.nextIndex, 2);
  assert.equal(toC.nextStatus, "testing_c");
});

test("v48 buildHeroThumbnails generates valid uncropped 1280x720 JPEG A and B thumbnails from a real MP4", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "v48-thumb-"));
  const mp4 = path.join(tmpDir, "sample.mp4");
  const thumbA = path.join(tmpDir, "thumb-a.jpg");
  const thumbB = path.join(tmpDir, "thumb-b.jpg");
  try {
    execFileSync(
      ffmpegPath(),
      [
        "-y", "-v", "error",
        "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=10:duration=12",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
        mp4,
      ],
      { stdio: "ignore" },
    );
    const res = buildHeroThumbnails(mp4, "Thử Nghiệm Ảnh Bìa Hero #shorts", thumbA, thumbB);
    assert.ok(res.thumbPath && fs.existsSync(res.thumbPath), "Primary hero thumbnail A must be created");
    assert.ok(res.thumbBPath && fs.existsSync(res.thumbBPath), "Backup hero thumbnail B must be created");
    assert.ok(res.pickedSecA !== undefined && res.pickedSecB !== undefined);
    assert.ok(Math.abs(res.pickedSecA! - res.pickedSecB!) >= 2.0, "A and B frames must come from distinct moments");
    const sizeA = fs.statSync(thumbA).size;
    assert.ok(sizeA > 8_000 && sizeA < 2 * 1024 * 1024, `Thumbnail A size out of bounds: ${sizeA}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v48 Video.tsx renders seriesTag badge and subscribe pill + uploader sets containsSyntheticMedia=false + 9-layer shield passes", () => {
  const videoSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "Video.tsx"), "utf8");
  assert.ok(videoSrc.includes("SeriesAndSubscribeOverlay"), "Video.tsx must mount SeriesAndSubscribeOverlay");
  assert.ok(videoSrc.includes("ĐĂNG KÝ"), "Subscribe reminder pill must be present");
  assert.ok(videoSrc.includes("fontFamily: FONT"), "Overlay must use crisp Vietnamese FONT");

  const uploadSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "youtube-upload-direct.ts"), "utf8");
  assert.ok(uploadSrc.includes("containsSyntheticMedia: false"), "Cartoon uploader must set containsSyntheticMedia=false");
  assert.ok(uploadSrc.includes("isVideoInPlaylist"), "Uploader must avoid duplicate playlist entries");

  const shield = runAntiFlawShield();
  assert.equal(shield.passed, true, `Anti-flaw shield failed: ${JSON.stringify(shield.checks.filter((c) => !c.pass))}`);
  assert.equal(shield.totalCount, 14, "Expected 14 checks across 11 shield layers");
});
