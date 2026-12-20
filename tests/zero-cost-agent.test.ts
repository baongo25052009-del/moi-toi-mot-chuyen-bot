import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { StorySchema } from "../src/schema";
import { AMBIENCE, MUSIC, PROPS, SFX } from "../src/catalog";
import { buildTimeline } from "../src/timeline";
import { loadLibrary } from "../scripts/location-lib";
import { AUDIO_VERSION } from "../scripts/prepare";
import { ALL_100_EPISODES } from "../scripts/script-bank-100";
import { auditStoryAudio, NIGHT_MOODY_BLACKLIST_SFX, NIGHT_MOODY_TRAP_FX } from "../scripts/autopilot/sound-and-publish-gate";
import { generateSrt } from "../scripts/autopilot/srt";
import { buildCaptionChunks } from "../src/scene/KaraokeCaptions";
import {
  ALLOWED_LOCATIONS,
  ALLOWED_PROPS,
  buildDirectorPrompt,
  buildFallbackShortFromBank,
  buildUploadMetadata,
  extractOwnerComment,
  extractTitleVariants,
  formatValidationError,
  listFallbackCandidates,
  normalizeRawAiStory,
  pickNextGenre,
  pickSmartPeakSlotVN,
  sanitizeStoryForCleanShort,
  validateStoryComplete,
  type PublishedHistory,
} from "../scripts/autopilot/zero-cost-agent";

const ROOT = path.resolve(import.meta.dirname, "..");

test("zero-cost-agent: every ALLOWED_LOCATION and ALLOWED_PROP exists in the engine", () => {
  const lib = loadLibrary();
  const locNames = new Set(lib.locations.map((l) => l.name));
  const props2d = new Set<string>(PROPS);

  for (const loc of ALLOWED_LOCATIONS) {
    assert.ok(locNames.has(loc), `ALLOWED_LOCATIONS missing on disk: ${loc}`);
  }
  for (const prop of ALLOWED_PROPS) {
    assert.ok(props2d.has(prop) || Boolean(lib.objects[prop]), `ALLOWED_PROPS missing in catalog/_objects.json: ${prop}`);
  }
});

test("zero-cost-agent: buildDirectorPrompt uses pullOut (never pullBack) and excludes moody blacklisted SFX/FX", () => {
  const prompt = buildDirectorPrompt("scifi", ["Old Title #shorts"]);
  assert.ok(!prompt.includes('"pullBack"'), "Prompt must never instruct Gemini to use invalid camera pullBack");
  assert.ok(prompt.includes('"pullOut"'), "Prompt must list valid pullOut camera");
  assert.ok(!prompt.includes("phone_prop"), "Prompt must not include non-existent phone_prop");
  assert.ok(!prompt.includes("glass_table"), "Prompt must not include non-existent glass_table");
  for (const banned of NIGHT_MOODY_BLACKLIST_SFX) {
    assert.ok(!prompt.includes(`"${banned}"`), `Prompt SFX list should exclude blacklisted moody SFX: ${banned}`);
  }
  for (const trap of NIGHT_MOODY_TRAP_FX) {
    assert.ok(!prompt.includes(`"${trap}"`), `Prompt FX list should exclude moody trap FX: ${trap}`);
  }
});

test("zero-cost-agent: normalizeRawAiStory repairs cast array, pullBack, idle, footstep, phone_prop, dissolve, and moody SFX", () => {
  const messy = {
    title: "Cánh Cửa Phòng Thí Nghiệm Số Bảy",
    format: "9:16",
    cleanMode: true,
    noTransitionSfx: true,
    voice: "vi-VN-HoaiMyNeural",
    rate: "+8%",
    music: "mystery",
    extraField: "ignored",
    cast: [
      { id: "ban", name: "Minh", color: "#2563eb", role: "hero" },
      { id: "linh", name: "Linh", color: "invalid-color" },
    ],
    shots: [
      {
        say: "Ba giờ sáng, Minh bật đèn pin bước vào hành lang tối om.",
        location: "open_world_cyber_lab",
        light: "horror_moon",
        grade: "horror_cold",
        framing: "wide",
        camera: "pullBack",
        transition: "dissolve",
        dof: "subtle",
        duration: 4.5,
        fx: ["fogCrawl", "glow"],
        sfx: ["footstep", "ding"],
        actors: [{ id: "ban", x: 0.35, z: 0.58, pose: "idle", expression: "fear", facing: "center", holding: "flashlight" }],
        props: [
          { id: "p1", type: "phone_prop", x: 0.65, z: 0.58 },
          { id: "p2", type: "glass_table", x: 0.72, z: 0.30 },
        ],
        beats: [{ at: "sáng", actor: "ban", pose: "shocked", expression: "panic", sfx: "pop" }],
      },
    ],
  };

  const normalized = normalizeRawAiStory(messy, "scifi");
  const parsed = StorySchema.parse(normalized);
  assert.ok(parsed.cast.ban && parsed.cast.linh);
  assert.equal(parsed.shots[0].camera, "pullOut");
  assert.equal(parsed.shots[0].transition, "cut");
  assert.equal(parsed.shots[0].actors[0].pose, "stand");
  assert.equal(parsed.shots[0].actors[0].expression, "scared");
  assert.equal(parsed.shots[0].actors[0].holding, "flashlight_prop");
  assert.equal(parsed.shots[0].props[0].type, "phone");
  assert.equal(parsed.shots[0].props[1].type, "coffee_table");
  assert.deepEqual(parsed.shots[0].fx, ["fogCrawl"]);
  assert.ok(parsed.shots[0].sfx.includes("footsteps"));
  assert.ok(!parsed.shots[0].sfx.includes("ding"));
  assert.equal(auditStoryAudio(parsed).passed, true);
});

test("zero-cost-agent: formatValidationError concisely reports path and received value without huge option dumps", () => {
  const res = StorySchema.safeParse({ title: "X", cast: [], shots: [{ say: "hi", camera: "pullBack" }] });
  assert.equal(res.success, false);
  const formatted = formatValidationError(res.error);
  assert.ok(formatted.includes("cast"), "Must report cast path");
  assert.ok(formatted.includes("shots.0.camera"), "Must report exact shot camera path");
  assert.ok(formatted.includes("pullBack"), "Must include invalid received value");
  assert.ok(formatted.length < 600, "Formatted Zod error must stay compact for LLM self-repair");
});

test("zero-cost-agent: sound-and-publish-gate.ts CLI fails closed on bad audio and passes on clean audio", () => {
  assert.throws(
    () =>
      execFileSync(
        "npx",
        ["tsx", "scripts/autopilot/sound-and-publish-gate.ts", "sound-audit", "stories/tieng-dan-luc-nua-dem-tang-tren.json"],
        { cwd: ROOT, stdio: "pipe" },
      ),
    "sound-audit CLI must exit non-zero on stories with blacklisted shimmer/thud SFX",
  );
  const okOut = execFileSync(
    "npx",
    ["tsx", "scripts/autopilot/sound-and-publish-gate.ts", "sound-audit", "stories/nh06-tang-13-luc-3-gio-sang-9x16.json"],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  assert.ok(okOut.includes("0 lỗi"));
});

test("zero-cost-agent: all 60 non-crush script-bank-100 fallback episodes pass Schema, Sound-Audit & Timeline cleanly", () => {
  const CRUSH_RE = /(crush|tình yêu|tỏ tình|người yêu|hẹn hò|đám cưới|hôn nhau|bạn gái|bạn trai|trà sữa.*nữ)/i;
  const nonCrush = ALL_100_EPISODES.filter(
    (ep) => ep.cat !== 2 && ep.cat !== 3 && !CRUSH_RE.test(`${ep.title} ${ep.acts.hook} ${ep.acts.twist}`),
  );
  assert.ok(nonCrush.length >= 50);

  for (const ep of nonCrush) {
    const story = buildFallbackShortFromBank(ep);
    const sa = auditStoryAudio(story);
    assert.equal(sa.passed, true, `Fallback ${ep.id} failed sound-audit: ${sa.errors.join("; ")}`);
    const tl = buildTimeline(story, null, null, null);
    assert.ok(tl.durationInFrames > 0);
  }

  // Verify the reference horror story and top fallback episode pass full validateStoryComplete (including preflight!)
  const nh06 = StorySchema.parse(JSON.parse(fs.readFileSync(path.join(ROOT, "stories/nh06-tang-13-luc-3-gio-sang-9x16.json"), "utf8")));
  assert.deepEqual(validateStoryComplete(nh06, { requireAiQuality: true }), { ok: true });

  const e042 = nonCrush.find((e) => e.id === "E042")!;
  assert.deepEqual(validateStoryComplete(buildFallbackShortFromBank(e042), { requireAiQuality: false }), { ok: true });
});

test("zero-cost-agent: generateSrt produces valid monotonic Vietnamese SubRip captions", () => {
  const nh06 = StorySchema.parse(JSON.parse(fs.readFileSync(path.join(ROOT, "stories/nh06-tang-13-luc-3-gio-sang-9x16.json"), "utf8")));
  const tl = buildTimeline(nh06, null, null, null);
  const srt = generateSrt(tl);
  const blocks = srt.trim().split(/\n\n+/);
  assert.ok(blocks.length >= nh06.shots.length, `Expected >= ${nh06.shots.length} SRT cues, got ${blocks.length}`);
  assert.match(blocks[0], /^1\n\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}\n.+$/);
  assert.ok(srt.includes("Ba giờ sáng"), "SRT must preserve Vietnamese text");
});

test("zero-cost-agent: pickSmartPeakSlotVN ignores skip-upload entries without videoId and skips taken uploaded dates", () => {
  const now = new Date("2026-12-09T10:00:00.000Z"); // 17:00 VN on Wed 2026-12-09
  const history: PublishedHistory = {
    entries: [
      {
        id: "uploaded-1",
        slug: "s1",
        title: "t1",
        genre: "horror",
        source: "gemini-free",
        storyPath: "stories/s1.json",
        videoId: "U7xPranEsUE",
        scheduledAtVN: "2026-12-09T20:30:00+07:00",
        scheduledAtUTC: "2026-12-09T13:30:00.000Z",
        createdAt: "2026-12-08T15:00:00.000Z",
      },
      {
        id: "skip-upload-only",
        slug: "s2",
        title: "t2",
        genre: "scifi",
        source: "script-bank-100",
        storyPath: "stories/s2.json",
        scheduledAtVN: "2026-12-10T19:00:00+07:00",
        createdAt: "2026-12-09T08:00:00.000Z",
      },
    ],
  };

  assert.equal(pickNextGenre("auto", history), "rule_bent");
  const slot = pickSmartPeakSlotVN("rule_bent", history, "auto", now);
  assert.equal(slot.dateKey, "2026-12-10", "Skip-upload entry without videoId must not block 2026-12-10");
  assert.equal(slot.vnIso, "2026-12-10T19:00:00+07:00");
});

test("zero-cost-agent: pickNextGenre rotates through all 7 diverse genres (starting with rule_bent) before repeating horror", () => {
  const history: PublishedHistory = { entries: [] };
  const picked: string[] = [];
  for (let i = 0; i < 7; i++) {
    const g = pickNextGenre("auto", history);
    picked.push(g);
    history.entries.push({
      id: `v${i}`,
      slug: `v${i}`,
      title: `Video ${i}`,
      genre: g,
      source: "gemini-free",
      storyPath: `stories/v${i}.json`,
      videoId: `vid_${i}`,
      createdAt: new Date().toISOString(),
    });
  }
  assert.equal(new Set(picked).size, 7, `Expected 7 distinct genres in first cycle, got: ${picked.join(", ")}`);
  assert.equal(picked[0], "rule_bent");
  assert.equal(picked[6], "horror");
});

test("zero-cost-agent: bright genres reject dark horror labs, 1-location clones, identical cast twins, and zero-distance walks", () => {
  const brightPrompt = buildDirectorPrompt("history_weird", []);
  assert.ok(!brightPrompt.includes("open_world_cyber_lab"), "Bright history prompt must not suggest cyber lab");
  assert.ok(!brightPrompt.includes('"scanlines"'), "Prompt must never suggest dirty scanlines FX");

  const darkClone = StorySchema.parse({
    title: "Test Clone #shorts",
    format: "9:16",
    cleanMode: true,
    noTransitionSfx: true,
    music: "tense",
    cast: {
      a: { name: "Minh", color: "#2563eb", outfit: "hoodie", hair: "short", hairColor: "#8a4b24" },
      b: { name: "Linh", color: "#f8fafc", outfit: "hoodie", hair: "short", hairColor: "#8a4b24" },
    },
    shots: Array.from({ length: 8 }, (_, idx) => ({
      say: "Minh đứng nhìn chiếc cửa thép trong phòng thí nghiệm tối om.",
      location: "open_world_cyber_lab",
      light: "horror_moon",
      grade: "horror_cold",
      framing: "wide",
      camera: "pushIn",
      actors: [{ id: "a", x: 0.4, z: 0.5, pose: "stand", expression: "worried", facing: "right" }],
      beats: [{ at: "nhìn", actor: "a", expression: "scared" }],
      events: idx < 3 ? [{ actor: "a", action: "walk", targetX: 0.41, targetZ: 0.5, at: "đứng", contactAt: "nhìn", endAt: "cửa" }] : [],
    })),
  });
  const res = validateStoryComplete(darkClone, { requireAiQuality: true, genre: "history_weird" });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.ok(res.report.includes("3 bối cảnh"), "Must enforce >= 3 distinct locations");
    assert.ok(res.report.includes("quá ngắn"), "Must reject fake micro-walks");
    assert.ok(res.report.includes("quá giống nhau"), "Must enforce distinct character silhouettes");
    assert.ok(res.report.includes("KHÔNG được tối om"), "Must reject dark horror styling on bright genres");
  }
});

test("zero-cost-agent: every catalog SFX, AMBIENCE, and MUSIC has a generator in gen_audio_assets.py and matching AUDIO_VERSION", () => {
  const py = fs.readFileSync(path.join(ROOT, "scripts/gen_audio_assets.py"), "utf8");
  const verMatch = py.match(/^VERSION\s*=\s*"([^"]+)"/m);
  assert.ok(verMatch, "gen_audio_assets.py must declare VERSION");
  assert.equal(verMatch[1], AUDIO_VERSION, `gen_audio_assets.py VERSION (${verMatch[1]}) must equal prepare.ts AUDIO_VERSION (${AUDIO_VERSION})`);

  const missingSfx = SFX.filter((s) => !py.includes(`S["${s}"]`) && !py.includes(`S['${s}']`));
  assert.deepEqual(missingSfx, [], `Missing SFX generators in gen_audio_assets.py: ${missingSfx.join(", ")}`);

  const missingAmb = AMBIENCE.filter((a) => !py.includes(`A["${a}"]`) && !py.includes(`A['${a}']`));
  assert.deepEqual(missingAmb, [], `Missing AMBIENCE generators in gen_audio_assets.py: ${missingAmb.join(", ")}`);

  const missingMus = MUSIC.filter((m) => m !== "none" && !py.includes(`"${m}"`) && !py.includes(`'${m}'`));
  assert.deepEqual(missingMus, [], `Missing MUSIC generators in gen_audio_assets.py: ${missingMus.join(", ")}`);
});

test("zero-cost-agent: buildUploadMetadata preserves live 13-char YouTube PL playlist IDs and ignores invalid ones", () => {
  const nh06 = StorySchema.parse(JSON.parse(fs.readFileSync(path.join(ROOT, "stories/nh06-tang-13-luc-3-gio-sang-9x16.json"), "utf8")));
  const live = JSON.parse(fs.readFileSync(path.join(ROOT, "state/playlists.json"), "utf8")) as {
    horror?: string;
    whatif?: string;
    shorts?: string;
  };
  const scifiMeta = buildUploadMetadata(nh06, "scifi", "Bình luận test", live);
  assert.deepEqual(scifiMeta.playlistIds, [live.whatif, live.shorts]);
  const histMeta = buildUploadMetadata(nh06, "history_weird", "Bình luận test", live);
  assert.deepEqual(histMeta.playlistIds, [live.whatif, live.shorts]);
  assert.ok(histMeta.description.includes("#ChuyenCoThat"));
  const horrorMeta = buildUploadMetadata(nh06, "horror", "Bình luận test", live);
  assert.deepEqual(horrorMeta.playlistIds, [live.horror, live.shorts]);
  const badMeta = buildUploadMetadata(nh06, "scifi", "Bình luận test", { whatif: "invalid", shorts: "" });
  assert.deepEqual(badMeta.playlistIds, []);
  assert.ok(scifiMeta.description.includes("?sub_confirmation=1"), "Description should include 1-tap subscribe confirmation link");
});

test("zero-cost-agent: v22 auto-repairs seated beat breaks, prop clipping overlap, all-act crush leaks, and bespoke ownerComment", () => {
  const repaired = StorySchema.parse(
    normalizeRawAiStory(
      {
        title: "Chủ Quán Ra Luật Lạ Và Pha Phản Đòn #shorts",
        ownerComment: "Nếu gặp ông chủ quán này bạn chọn lách luật (A) hay bỏ về (B)? 👇",
        format: "9:16",
        cleanMode: true,
        music: "upbeat",
        cast: {
          minh: { name: "Minh", color: "#2563eb", outfit: "hoodie", hair: "spiky", hairColor: "#111827" },
        },
        shots: [
          {
            say: "Minh đang ngồi uống cà phê thì nghe hóa đơn một tỷ.",
            location: "open_world_cafe",
            light: "diorama_warm",
            grade: "warm",
            framing: "medium",
            camera: "pushIn",
            quote: "minh",
            actors: [{ id: "minh", x: 0.45, z: 0.5, pose: "sit", seated: true, expression: "neutral", facing: "right" }],
            props: [{ id: "desk1", type: "table", x: 0.46, z: 0.52 }],
            beats: [{ at: "nghe", actor: "minh", pose: "shockJump", expression: "shocked" }],
          },
        ],
      },
      "clever_trick",
    ),
  );
  assert.equal(repaired.shots[0].beats[0].pose, "jawDrop", "Seated actor beat must not break into standing shockJump");
  assert.equal(repaired.shots[0].actors[0].talking, true, "Quoted speaker must auto-enable talking lip-sync");
  const dx = Math.abs(repaired.shots[0].props[0].x - repaired.shots[0].actors[0].x);
  const dz = Math.abs(repaired.shots[0].props[0].z - repaired.shots[0].actors[0].z);
  assert.ok(dx >= 0.17 || dz >= 0.16, `Overlapping prop must be separated from actor (got dx=${dx}, dz=${dz})`);

  // Ensure E031 (which mentions Crush in climax) is strictly blocked from fallback candidates
  const candidates = listFallbackCandidates("history_weird", { entries: [] });
  assert.ok(!candidates.some((ep) => ep.id === "E031"), "E031 mentions Crush in climax and must be excluded from fallback");
  for (const ep of candidates) {
    const story = buildFallbackShortFromBank(ep);
    for (const s of story.shots) {
      assert.ok(!s.actors.some((a) => a.pose === "blushShy" || a.expression === "love"), `Fallback ${ep.id} must not use blushShy/love`);
    }
  }

  // Custom ownerComment extraction accepts genuine story question and rejects crush/URL spam
  assert.equal(
    extractOwnerComment({ ownerComment: "Nếu gặp luật này bạn chọn A hay B? 👇" }, "rule_bent"),
    "Nếu gặp luật này bạn chọn A hay B? 👇",
  );
  assert.ok(
    !extractOwnerComment({ ownerComment: "Bấm link https://spam.example ngay!" }, "rule_bent").includes("spam.example"),
    "Must reject URL spam in ownerComment",
  );
  assert.ok(
    !extractOwnerComment({ ownerComment: "Bạn có thích Crush của mình không?" }, "rule_bent").includes("Crush"),
    "Must reject crush content in ownerComment",
  );
});

test("zero-cost-agent: v23 locks bean2d style and enforces 1:1 narration-to-action choreography, FX hygiene, emotion sync & 9:16 margins", () => {
  const raw = {
    title: "Thử Thách Dưới Đáy Biển Và Đường Phố #shorts",
    format: "9:16",
    cleanMode: true,
    characterStyle: "figurine3d",
    music: "curious",
    cast: {
      nam: { name: "Nam", color: "#2563eb", outfit: "hoodie", hair: "spiky", hairColor: "#1e293b" },
      mai: { name: "Mai", color: "#e11d48", outfit: "vest", hair: "bob", hairColor: "#173440", lashes: true },
    },
    shots: [
      {
        say: "Trong quán cà phê ấm áp, Nam mỉm cười vui vẻ trò chuyện cùng Mai.",
        location: "open_world_cafe",
        light: "diorama_warm",
        framing: "medium",
        camera: "pushIn",
        fx: ["godrays", "dust"],
        actors: [
          { id: "nam", x: 0.12, z: 0.52, pose: "wave", expression: "cry", facing: "right", talking: true },
          { id: "mai", x: 0.88, z: 0.52, pose: "reachGlass", expression: "sad", facing: "left", talking: false },
        ],
      },
      {
        say: "Nam lặn xuống đáy biển sâu tối đen giữa áp suất nước khủng khiếp.",
        location: "open_world_tropical_beach",
        light: "day",
        framing: "wide",
        camera: "tracking",
        fx: ["godrays"],
        actors: [{ id: "nam", x: 0.34, z: 0.54, pose: "barricade", expression: "scared", facing: "right" }],
      },
      {
        say: "Giữa phố đông, Nam bỏ chạy thật nhanh để kịp chuyến xe cuối.",
        location: "open_world_city",
        light: "day",
        framing: "full",
        camera: "tracking",
        actors: [{ id: "nam", x: 0.30, z: 0.54, pose: "pointBrain", expression: "worried", facing: "right" }],
        props: [{ id: "stray_mug", type: "ceramic_mug_3d", x: 0.65, z: 0.52 }],
      },
      {
        say: "Nam bất ngờ vấp dây điện rồi ngã sóng soài xuống nền gạch.",
        location: "open_world_city",
        light: "day",
        framing: "full",
        camera: "pushIn",
        actors: [{ id: "nam", x: 0.45, z: 0.54, pose: "hero", expression: "neutral", facing: "right" }],
      },
    ],
  };

  const parsed = StorySchema.parse(normalizeRawAiStory(raw, "whatif"));
  assert.equal(parsed.characterStyle, "bean2d", "HARD RULE: must always force bean2d, never figurine3d");

  // Shot 0: indoor cafe -> godrays stripped, wave/reachGlass replaced, crying fixed to happy, 2 actors clamped inside [0.28, 0.72]
  const s0 = parsed.shots[0];
  assert.ok(!s0.fx.includes("godrays"), "Indoor cafe must never keep godrays");
  assert.notEqual(s0.actors[0].pose, "wave", "Unjustified wave must be replaced");
  assert.notEqual(s0.actors[1].pose, "reachGlass", "Unjustified reachGlass must be replaced");
  assert.equal(s0.actors[0].expression, "happy", "Smiling narration must not render cry expression");
  assert.equal(s0.actors[1].expression, "happy", "Smiling narration must not render sad expression");
  assert.ok(s0.actors[0].x >= 0.28 && s0.actors[0].x <= 0.72, `Actor 0 x=${s0.actors[0].x} must stay inside 9:16 safe bounds`);
  assert.ok(s0.actors[1].x >= 0.28 && s0.actors[1].x <= 0.72, `Actor 1 x=${s0.actors[1].x} must stay inside 9:16 safe bounds`);
  assert.ok(Math.abs(s0.actors[1].x - s0.actors[0].x) >= 0.24, "Two actors must stay separated >= 0.24");

  // Shot 1: deep ocean narration -> switches beach to open_world_underwater_ocean, pose=swim, adds bubbles + moveTo
  const s1 = parsed.shots[1];
  assert.equal(s1.location, "open_world_underwater_ocean");
  assert.equal(s1.actors[0].pose, "swim");
  assert.ok(typeof s1.actors[0].moveTo === "number" && Math.abs(s1.actors[0].moveTo - s1.actors[0].x) >= 0.14);
  assert.ok(s1.fx.includes("bubbles") && !s1.fx.includes("godrays"));

  // Shot 2: running narration -> pose=run + real moveTo locomotion + stray outdoor mug removed
  const s2 = parsed.shots[2];
  assert.equal(s2.actors[0].pose, "run");
  assert.ok(typeof s2.actors[0].moveTo === "number" && Math.abs(s2.actors[0].moveTo - s2.actors[0].x) >= 0.16);
  assert.equal(s2.props.length, 0, "Stray ceramic_mug_3d on bare city street without table must be removed");

  // Shot 3: falling narration -> beat injected on cue word with pose=fall & timeline compiles cleanly
  const s3 = parsed.shots[3];
  assert.ok(s3.beats.some((b) => b.pose === "fall"), "Falling narration must trigger pose='fall' beat");
  const tl = buildTimeline(parsed, null, null, null);
  assert.ok(tl.durationInFrames > 0);
});

test("zero-cost-agent: v24 enables burnCaptions, loopBack, auto silenceDrop, 3 <=60-char A/B titles, fast fallback cuts, and karaoke chunks", () => {
  const e042 = ALL_100_EPISODES.find((e) => e.id === "E042")!;
  const fb = buildFallbackShortFromBank(e042);

  assert.equal(fb.characterStyle, "bean2d");
  assert.equal(fb.voice, "Ngọc Huyền");
  assert.equal(fb.burnCaptions, true);
  assert.equal(fb.loopBack, true);
  assert.ok(fb.shots.length >= 8, `Fast-split fallback must expand to >= 8 snappy shots, got ${fb.shots.length}`);
  assert.ok(!/^Tưởng tượng\b/i.test(fb.shots[0].say), `Shot 0 must strip 'Tưởng tượng' warm-up: ${fb.shots[0].say}`);
  assert.ok(!/Comment/i.test(fb.shots[fb.shots.length - 1].say), `Last shot must strip spoken CTA: ${fb.shots[fb.shots.length - 1].say}`);
  assert.ok(fb.shots.some((s) => s.silenceDrop === true), "Sanitized Short must auto-mark silenceDrop on twist shot");

  const sanitized = sanitizeStoryForCleanShort(fb);
  assert.equal(sanitized.shots[sanitized.shots.length - 1].silenceDrop, true);

  const variants = extractTitleVariants(
    {
      titleVariants: [
        "Tiếng Gõ Cửa Lúc Ba Giờ Sáng Ngoài Hành Lang #shorts",
        "Đừng Bao Giờ Mở Cửa Khi Đồng Hồ Chỉ Ba Giờ Sáng Nhé Các Bạn Ơi Quá Dài Rồi",
      ],
    },
    sanitized,
    "horror",
  );
  assert.equal(variants.length, 3);
  for (const v of variants) {
    assert.ok(v.length >= 10 && v.length <= 60, `Title variant must be 10..60 chars, got ${v.length}: "${v}"`);
    assert.ok(!/#shorts/i.test(v), `A/B title variant must not stuff #shorts: "${v}"`);
  }
  assert.equal(new Set(variants.map((v) => v.toLowerCase())).size, 3, "All 3 A/B title variants must be distinct");

  const sampleWords = [
    { text: "Ba", start: 0.0, end: 0.18 },
    { text: "giờ", start: 0.19, end: 0.35 },
    { text: "sáng,", start: 0.36, end: 0.60 },
    { text: "tiếng", start: 0.70, end: 0.90 },
    { text: "gõ", start: 0.91, end: 1.08 },
    { text: "cửa", start: 1.09, end: 1.30 },
    { text: "vang", start: 1.31, end: 1.50 },
    { text: "lên", start: 1.51, end: 1.70 },
    { text: "ngoài", start: 1.71, end: 1.92 },
    { text: "hành", start: 1.93, end: 2.10 },
    { text: "lang!", start: 2.11, end: 2.40 },
  ];
  const chunks = buildCaptionChunks(sampleWords);
  assert.ok(chunks.length >= 2, `Expected >= 2 karaoke chunks, got ${chunks.length}`);
  for (const ch of chunks) {
    assert.ok(ch.words.length >= 1 && ch.words.length <= 5, `Chunk word count ${ch.words.length} exceeds 5`);
    const text = ch.words.map((w) => w.text).join(" ");
    assert.ok(text.length <= 32, `Chunk text too wide (${text.length} chars): "${text}"`);
  }
});





