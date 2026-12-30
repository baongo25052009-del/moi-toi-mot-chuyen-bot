import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { critiqueStory } from "../scripts/autopilot/story-critic";
import { buildCaptionChunks, groupCompoundTokens } from "../src/scene/KaraokeCaptions";
import { SIZE } from "../src/location3d/stage";

const REPO = path.resolve(import.meta.dirname, "..");

test("v50 #1: Default 60fps CFR mode is clean dup (zero optical-flow face ghosting on cartoon snaps)", () => {
  const cr = fs.readFileSync(path.join(REPO, "scripts", "autopilot", "chunk-render.ts"), "utf8");
  assert.match(cr, /const interpMode = args\.find\(.*?\)\?\.split\("="\)\[1\] \?\? "dup";/, "chunk-render must default to dup");
  const agent = fs.readFileSync(path.join(REPO, "scripts", "autopilot", "zero-cost-agent.ts"), "utf8");
  assert.match(agent, /"--interp=dup"/, "zero-cost-agent must pass --interp=dup explicitly");
  const heal = fs.readFileSync(path.join(REPO, "scripts", "autopilot", "self-heal-video.ts"), "utf8");
  assert.ok(!heal.includes("mi_mode=mci"), "self-heal-video must not smear cartoon faces with mi_mode=mci");
});

test("v50 #2: Diegetic screens & monitor_wall_3d contain rich UI (no blank blue rectangles or twin neon bars)", () => {
  const propsSrc = fs.readFileSync(path.join(REPO, "src", "scene", "props", "Props.tsx"), "utf8");
  assert.match(propsSrc, /case "phone":[\s\S]{0,1200}20:30/, "phone must render status bar & notification UI");
  assert.match(propsSrc, /case "laptop":[\s\S]{0,1600}scanY/, "laptop must render animated scan bar & photo preview");
  assert.match(propsSrc, /case "magnifier":[\s\S]{0,600}#5c3317/, "magnifier must render wood/metal handle & glass lens");
  assert.match(propsSrc, /magnifier:\s*\{\s*s:\s*0\.42/, "held magnifier must scale to handheld 0.42");

  const objs = JSON.parse(fs.readFileSync(path.join(REPO, "locations", "_objects.json"), "utf8"));
  const mw = objs.monitor_wall_3d;
  assert.ok(mw.parts.length >= 12, "monitor_wall_3d must have rich multi-panel screen parts");
  assert.ok(mw.parts.some((p: { cyl?: number[] }) => Array.isArray(p.cyl)), "monitor_wall_3d must include lunar/radar circular panel");

  const sp = JSON.parse(fs.readFileSync(path.join(REPO, "locations", "open_world_spaceport.json"), "utf8"));
  const crystals = sp.parts.filter((p: { use?: string }) => p.use === "crystal_cluster");
  assert.equal(crystals.length, 0, "open_world_spaceport must not stick neon crystal spikes behind characters' heads");
});

test("v50 #3: Scene3D suppresses calm-pose speedlines & pulls attached props forward at handheld scale", () => {
  const s3d = fs.readFileSync(path.join(REPO, "src", "location3d", "Scene3D.tsx"), "utf8");
  assert.match(s3d, /pKin\?\.attachedTo[\s\S]{0,400}0\.16/, "attached props must nudge toward camera to avoid clipping torso");
  assert.match(s3d, /const handCap = .*HELD\[p\.type/, "attached 2D props must apply HELD scale cap");
  assert.match(s3d, /f === "speedlines" && (?:isCalmShot|!hasLiveSpeedAction)/, "calm shots must suppress anime speedlines");
});

test("v51 #1: KaraokeCaptions never splits Vietnamese compound words and groups full phrases for highlight", () => {
  const sentence =
    "Nhưng nhà thiên văn học khẳng định đó không phải phi thuyền trong không gian hay công trình vũ trụ cổ đại";
  const words = sentence.split(/\s+/).map((text, i) => ({ text, start: i * 0.2, end: i * 0.2 + 0.18 }));
  const tokens = groupCompoundTokens(words).map((t) => t.text.toLowerCase());
  assert.ok(tokens.includes("nhà thiên văn học"), `Expected intact phrase, got: ${tokens.join(" | ")}`);
  assert.ok(tokens.includes("phi thuyền"), `Expected intact phrase, got: ${tokens.join(" | ")}`);
  assert.ok(tokens.includes("không gian"), `Expected intact phrase, got: ${tokens.join(" | ")}`);
  assert.ok(tokens.includes("công trình"), `Expected intact phrase, got: ${tokens.join(" | ")}`);
  assert.ok(tokens.includes("vũ trụ"), `Expected intact phrase, got: ${tokens.join(" | ")}`);

  const chunks = buildCaptionChunks(words).map((c) => c.words.map((w) => w.text).join(" ").toLowerCase());
  for (const ch of chunks) {
    assert.ok(!/\bthiên văn$/.test(ch) && !/^học\b/.test(ch), `Split thiên văn học in chunk: "${ch}"`);
    assert.ok(!/\bphi$/.test(ch) && !/^thuyền\b/.test(ch), `Split phi thuyền in chunk: "${ch}"`);
    assert.ok(!/\bvũ$/.test(ch) && !/^trụ\b/.test(ch), `Split vũ trụ in chunk: "${ch}"`);
    assert.ok(!/\bcông$/.test(ch) && !/^trình\b/.test(ch), `Split công trình in chunk: "${ch}"`);
  }
});

test("v51 #2: story-critic flags monoculture, empty stages, calm speedlines, solo-only cast, idle stand & unverified claims", () => {
  const bad = critiqueStory({
    title: "Bức Ảnh Kỳ Lạ",
    shots: Array.from({ length: 8 }, (_, i) => ({
      say:
        i === 0
          ? "Nhìn bức ảnh mặt trăng năm xưa này xem."
          : i === 5
            ? "Công nghệ AI hiện đại đã quét và thấy ba vết bụi tương tự."
            : "Nhiều người đứng nhìn và suy nghĩ rất lâu về nó.",
      location: "open_world_spaceport",
      framing: i === 0 ? "close" : "medium",
      camAngle: i % 2 === 0 ? "eye" : "high",
      camera: i % 2 === 0 ? "pushIn" : "arcLeft",
      actors: [{ id: "a", pose: "stand", expression: "surprised" }],
      props: [],
      fx: i === 2 ? ["speedlines"] : [],
      beats: [],
      events: [],
    })) as never,
  });
  const w = bad.weaknesses.join(" | ");
  assert.match(w, /1 bối cảnh duy nhất/);
  assert.match(w, /trống đạo cụ/);
  assert.match(w, /speedlines/);
  assert.match(w, /không bao giờ đứng chung khung/);
  assert.match(w, /đứng yên không cử động/);
  assert.match(w, /không rõ nguồn/);
});

test("v51 #3: Framing matches 02_PHAN_CANH.md (~45-65% medium) and skill pack + Python tools are installed", () => {
  assert.ok(SIZE.medium >= 0.50 && SIZE.medium <= 0.65, `medium=${SIZE.medium} must fill ~50-65%`);
  assert.ok(SIZE.full >= 0.40, `full=${SIZE.full} must avoid microscopic characters`);
  assert.ok(SIZE.wide >= 0.28, `wide=${SIZE.wide} must avoid barren half-floor shots`);
  assert.ok(fs.existsSync(path.join(REPO, "skills", "moitoi-claude-shorts", "SKILL.md")));
  assert.ok(fs.existsSync(path.join(REPO, "skills", "moitoi-claude-shorts", "references", "00_PROMPT_CHINH.md")));
  assert.ok(fs.existsSync(path.join(REPO, "tools", "chia_phu_de.py")));
  assert.ok(fs.existsSync(path.join(REPO, "tools", "kiem_tra_video.py")));
  assert.ok(fs.existsSync(path.join(REPO, "tools", "render_parts.py")));
});
