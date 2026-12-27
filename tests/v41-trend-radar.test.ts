import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  classifyPattern,
  formatViewsVN,
  isStoryWorthyTrend,
  parseRssTitles,
  parseShortsFromChannelHtml,
  parseViewCount,
} from "../scripts/autopilot/trend-radar";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

test("v41 #1: parseViewCount and formatViewsVN handle million/thousand formats cleanly", () => {
  assert.equal(parseViewCount("15 million views"), 15_000_000);
  assert.equal(parseViewCount("7.4M views"), 7_400_000);
  assert.equal(parseViewCount("51 thousand views"), 51_000);
  assert.equal(parseViewCount("1.2K"), 1_200);
  assert.equal(formatViewsVN(7_400_000), "7,4 triệu lượt xem");
  assert.equal(formatViewsVN(51_000), "51K lượt xem");
});

test("v41 #2: parseShortsFromChannelHtml parses English and Vietnamese Shorts labels and skips meme edits", () => {
  const sampleHtml = [
    `"accessibilityText":"The Instinct That Makes You Crash, 15 million views - play Short"`,
    `"accessibilityText":"How One Cart Stopped an Entire Army, 12 million views - play Short"`,
    `"accessibilityText":"For My Brother (Animation Meme) #shorts, 920 thousand views - play Short"`,
    `"accessibilityText":"Mẹo hay ngoài đời, 2,5 triệu lượt xem - phát video Shorts"`,
  ].join(" ");
  const items = parseShortsFromChannelHtml("Ricks Clips", sampleHtml, 10);
  assert.equal(items.length, 3);
  assert.equal(items[0].views, 15_000_000);
  assert.equal(items[1].patternNote, classifyPattern("How One Cart Stopped an Entire Army"));
  assert.ok(items[1].patternNote.includes("Cách hoạt động"));
  assert.equal(items[2].title, "Mẹo hay ngoài đời");
});

test("v41 #3: RSS parser & safety filter block sports, lottery, politics and keep science/curiosity hooks", () => {
  assert.equal(isStoryWorthyTrend("persib đấu với psim"), false);
  assert.equal(isStoryWorthyTrend("xsmb - thống kê giải đặc biệt"), false);
  assert.equal(isStoryWorthyTrend("Chủ tịch nước tuyên bố chính sách mới"), false);
  assert.equal(isStoryWorthyTrend("'Khói đóng băng' chịu nhiệt 1.000 độ C"), true);

  const xml = `
    <rss><channel>
      <item><title>90phut.vn trực tiếp bóng đá</title><ht:approx_traffic>500+</ht:approx_traffic></item>
      <item><title>'Khói đóng băng' chịu nhiệt 1.000 độ C - VnExpress</title></item>
      <item><title>AI phát hiện chi tiết bị bỏ qua 58 năm trong ảnh Apollo 8 - VnExpress</title></item>
    </channel></rss>
  `;
  const parsed = parseRssTitles(xml, "sci_vn", 10);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].genreHint, "science_mystery");
});

test("v41 #4: Trend Radar is wired into evolution-agent, zero-cost-agent, and both CI workflows", () => {
  const evoSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/evolution-agent.ts"), "utf8");
  const agentSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/zero-cost-agent.ts"), "utf8");
  const rdWf = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/autonomous-rd-evolution.yml"), "utf8");
  const autoWf = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/daily-youtube-autopilot.yml"), "utf8");

  assert.ok(evoSrc.includes("runTrendRadar"));
  assert.ok(agentSrc.includes("state\", \"trending-topics.json"));
  assert.ok(rdWf.includes("trends") && rdWf.includes("YT_REFRESH_TOKEN") && rdWf.includes("state/trending-topics.json"));
  assert.ok(autoWf.includes("trend-radar.ts") && autoWf.includes("state/trending-topics.json"));
});
