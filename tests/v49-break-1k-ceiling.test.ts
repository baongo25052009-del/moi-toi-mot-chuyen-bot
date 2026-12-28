import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { critiqueStory } from "../scripts/autopilot/story-critic";
import { evaluateTitleAbTest } from "../scripts/autopilot/youtube-growth";
import { clampTitle60 } from "../scripts/autopilot/zero-cost-agent";
import { runAntiFlawShield } from "../scripts/qa/anti-flaw-shield";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

test("v49 clampTitle60 never leaves dangling Vietnamese fragments like Suốt, Thời, Hạnh", () => {
  const t1 = clampTitle60("Sẽ Ra Sao Nếu Bạn Phải Sống Chỉ Với 10.000đ Mỗi Ngày Suốt 30 Ngày? #shorts");
  assert.ok(!/\b(suốt|và|của|là|với|khi|để|mà|thời|hạnh)$/i.test(t1), `Dangling word in t1: "${t1}"`);
  assert.ok(t1.length <= 58, `Too long: ${t1.length}`);

  const t2 = clampTitle60("Người Nhìn Thấy Tương Lai 5 Giây Đấu Người Quay Ngược Thời Gian! #shorts");
  assert.ok(!/\b(thời|suốt|hạnh|và|của)$/i.test(t2), `Dangling word in t2: "${t2}"`);

  const t3 = clampTitle60("Người Bất Tử Đấu Người Giàu Nhất Thế Giới: Ai Sống Hạnh Phúc Hơn? #shorts");
  assert.ok(!/\b(hạnh|thời|suốt)$/i.test(t3), `Dangling word in t3: "${t3}"`);
  assert.equal(t3, "Người Bất Tử Đấu Người Giàu Nhất Thế Giới");
});

test("v49 critiqueStory penalizes vast shot[0], silent hook, missing mid re-hook, and moral endings", () => {
  const bad = critiqueStory({
    title: "Sẽ Ra Sao Nếu Bạn Sống Với 10k Suốt #shorts",
    shots: [
      {
        say: "Nhìn kĩ bức ảnh mặt trăng năm xưa này xem, bạn có thấy điều gì bất thường không?",
        framing: "vast",
        sfx: [],
        camAngle: "worm",
        camera: "pushIn",
      },
      { say: "Anh ấy cầm kính lúp soi vào tấm hình cũ kỹ.", framing: "medium", camAngle: "eye", camera: "arcLeft" },
      { say: "Mọi người bàn tán rất nhiều về tấm ảnh này.", framing: "full", camAngle: "high", camera: "panLeft" },
      { say: "Họ tìm thấy ba vết bụi nhỏ trên cuộn phim cũ.", framing: "wide", camAngle: "low", camera: "pullOut" },
      { say: "Thế mới biết vũ trụ rộng lớn luôn chứa đựng vô số điều kì thú chờ ta khám phá.", framing: "wide", camAngle: "eye", camera: "pullOut" },
    ],
  });
  assert.ok(bad.dimensions.hookStrength < 50, `Expected harsh hookStrength penalty, got ${bad.dimensions.hookStrength}`);
  assert.ok(bad.dimensions.pacingTwist < 50, `Expected harsh moral-ending penalty, got ${bad.dimensions.pacingTwist}`);
  assert.ok(bad.weaknesses.some((w) => /vast/.test(w)), "Must flag vast shot[0]");
  assert.ok(bad.weaknesses.some((w) => /đạo lý/i.test(w)), "Must flag moral ending");
  assert.ok(bad.weaknesses.some((w) => /cụt từ/i.test(w)), "Must flag truncated title");

  const sharp = critiqueStory({
    title: "Bức Ảnh 1968 Giấu Vật Thể Lạ Suốt 58 Năm!",
    shots: [
      { say: "Bức ảnh mặt trăng năm 1968 bỗng lộ vật thể lạ!", framing: "close", sfx: ["click"], camAngle: "eye", camera: "pushIn", beats: [{ at: "lộ" }] },
      { say: "Cả phòng thí nghiệm đứng hình khi phóng to gấp mười.", framing: "vast", camAngle: "worm", camera: "craneDown" },
      { say: "Ai ngờ ngay giây sau, chiếc máy quét phát hiện sự thật.", framing: "medium", camAngle: "ots", camera: "arcRight", beats: [{ at: "phát" }] },
      { say: "Không phải người ngoài hành tinh mà là trò lừa của chính tay kỹ sư.", framing: "close", camAngle: "dutch", camera: "pushIn", silenceDrop: true, beats: [{ at: "lừa" }] },
    ],
  });
  assert.ok(sharp.dimensions.hookStrength >= 85, `Expected crisp hookStrength >= 85, got ${sharp.dimensions.hookStrength}`);
  assert.ok(sharp.dimensions.pacingTwist >= 60 && sharp.dimensions.pacingTwist >= bad.dimensions.pacingTwist + 50, `Expected strong rehook+twist pacingTwist advantage, got sharp=${sharp.dimensions.pacingTwist} vs bad=${bad.dimensions.pacingTwist}`);
});

test("v49 evaluateTitleAbTest rescues videos trapped under 1K median (900-1050 views) instead of skipping them", () => {
  const t0 = Date.UTC(2026, 11, 20, 4, 15, 0);
  const now = t0 + 72 * 3_600_000;
  const trapped = {
    videoId: "dJbE_1K8Sac",
    title: "Mật Mã Thí Nghiệm Phòng Bốn Mươi Tư #shorts",
    titleVariants: [
      "Mật Mã Thí Nghiệm Phòng Bốn Mươi Tư",
      "Đừng Nhập Mật Mã Phòng 44 Nếu Không Muốn Gặp Chuyện Này",
      "Bên Trong Phòng 44 Đang Giấu Bí Mật Gì?",
    ] as [string, string, string],
    activeTitleIndex: 0,
    abStatus: "testing_a" as const,
    publishedAt: new Date(t0).toISOString(),
  };

  // Channel median is 1149 -> 900 views is clearly underperforming (< 1103) and MUST rotate to B!
  const res900 = evaluateTitleAbTest(trapped, 900, 1149, now);
  assert.equal(res900.action, "swap_title");
  assert.equal(res900.nextIndex, 1);

  // Even 1049 views (< 1149 * 0.96 = 1103) rotates to B to try breaking out of 1K jail!
  const res1049 = evaluateTitleAbTest(trapped, 1049, 1149, now);
  assert.equal(res1049.action, "swap_title");

  // 1285 views is NOT yet "winning" (threshold = max(1800, 1149*1.45 = 1666) -> 1800), just keep tracking!
  const res1285 = evaluateTitleAbTest(trapped, 1285, 1149, now);
  assert.equal(res1285.action, "keep");

  // 1950 views genuinely breaks out of 1K jail -> lock winning!
  const res1950 = evaluateTitleAbTest(trapped, 1950, 1149, now);
  assert.equal(res1950.action, "mark_winning");
});

test("v49 Video.tsx shows punchy HookBanner (0-2.2s) and trims end subscribe pill to 1.45s + 9-layer shield passes", () => {
  const videoSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "Video.tsx"), "utf8");
  assert.ok(videoSrc.includes("buildHookHeadline"), "Video.tsx must generate punchy HookBanner headline");
  assert.ok(videoSrc.includes("totalSec - 1.45"), "Subscribe pill must be trimmed to final 1.45s to avoid early swipe-away");

  const agentSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "zero-cost-agent.ts"), "utf8");
  assert.ok(agentSrc.includes("PHÁ TRẦN 1K VIEW"), "Director prompt must carry v49 break-1k rules");
  assert.ok(!agentSrc.includes('Cảnh S00: <= 16 từ, \\`framing: "vast"\\`'), "Must NOT instruct vast framing for shot[0]");

  const shield = runAntiFlawShield();
  assert.equal(shield.passed, true, `Anti-flaw shield failed: ${JSON.stringify(shield.checks.filter((c) => !c.pass))}`);
});
