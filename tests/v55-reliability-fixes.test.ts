import test from "node:test";
import assert from "node:assert/strict";
import { StorySchema } from "../src/schema";
import { auditCinemaAndMotion, auditFullLogicAndContinuity } from "../src/events/storyQuality";
import { healStoryObject } from "../scripts/autopilot/self-heal-video";
import { filterBlurredRuns } from "../scripts/qa/metrics";
import { extractAddedLines, scanCodeSafety } from "../scripts/autopilot/self-coder";

test("v55.2 #1: filterBlurredRuns ignores 1-2 isolated cut/motion frames but catches >=3 frame blurred runs", () => {
  assert.deepEqual(filterBlurredRuns([]), []);
  assert.deepEqual(filterBlurredRuns([42]), []);
  assert.deepEqual(filterBlurredRuns([42, 43, 108]), []);
  assert.deepEqual(filterBlurredRuns([10, 11, 50, 51, 52, 53, 99]), [50, 51, 52, 53]);
  assert.deepEqual(filterBlurredRuns([5, 6, 7]), [5, 6, 7]);
});

test("v55.2 #2: auditWorldContinuity allows genuine multi-century time-skip while healStoryObject fixes run-in-place and teleports idempotently", () => {
  const story = StorySchema.parse({
    title: "Kiểm thử mạch truyện và tự sửa",
    cast: {
      a: { name: "Người Bất Tử", color: "#0284c7" },
    },
    shots: [
      {
        say: "Mở đầu nhân vật chạy vội qua hành lang sáng rực.",
        location: "open_world_penthouse_office",
        actors: [{ id: "a", x: 0.5, z: 0.5, pose: "run", expression: "shocked" }],
        props: [{ type: "umbrella_glow_3d", x: 0.6, z: 0.5 }],
      },
      {
        say: "Một trăm năm trôi qua, thế giới đã đổi khác hoàn toàn.",
        location: "open_world_prehistoric_wild",
        actors: [{ id: "a", x: 0.5, z: 0.5, pose: "think", expression: "neutral" }],
      },
      { say: "Cảnh ba tiếp tục quan sát dấu tích cổ đại.", location: "open_world_prehistoric_wild", actors: [{ id: "a", x: 0.5, z: 0.5 }] },
      { say: "Cảnh bốn suy ngẫm về giá trị từng ngày sống.", location: "open_world_prehistoric_wild", actors: [{ id: "a", x: 0.5, z: 0.5 }] },
      { say: "Cảnh năm bước đi giữa rừng cây xanh rì.", location: "open_world_prehistoric_wild", actors: [{ id: "a", x: 0.5, z: 0.5 }] },
      { say: "Cảnh sáu mỉm cười trước tương lai mới.", location: "open_world_prehistoric_wild", actors: [{ id: "a", x: 0.5, z: 0.5 }] },
    ],
  });

  // Century time-skip ("Một trăm năm trôi qua") must pass world continuity
  assert.equal(auditFullLogicAndContinuity(story).length, 0);

  // healStoryObject fixes run-in-place, floating umbrella_glow_3d, and flat camera angles — and is idempotent
  const first = healStoryObject(story);
  assert.equal(auditCinemaAndMotion(first.story).length, 0);
  assert.equal(first.story.shots[0].props.some((p) => p.type === "umbrella_glow_3d"), false);
  assert.equal(first.story.shots[0].actors[0].holding, "umbrella");

  const second = healStoryObject(first.story);
  assert.equal(second.actions.length, 0, "healStoryObject must converge idempotently");
});

test("v55.2 #3: self-coder extractAddedLines allows unchanged safe context while still blocking newly added forbidden calls", () => {
  const target = [
    'if (f.endsWith(".part")) fs.rmSync(path.join(chunkDir, f), { force: true });',
    "const totalChunks = Math.ceil(totalFrames / chunkFrames);",
  ].join("\n");
  const safeReplacement = [
    'if (f.endsWith(".part")) fs.rmSync(path.join(chunkDir, f), { force: true });',
    "const totalChunks = Math.max(1, Math.ceil(totalFrames / chunkFrames));",
  ].join("\n");
  const addedSafe = extractAddedLines(target, safeReplacement);
  assert.equal(scanCodeSafety("scripts/autopilot/chunk-render.ts", addedSafe).length, 0);

  const unsafeReplacement = [
    'if (f.endsWith(".part")) fs.rmSync(path.join(chunkDir, f), { force: true });',
    'fs.rmSync("/tmp/bad", { force: true });',
  ].join("\n");
  const addedUnsafe = extractAddedLines(target, unsafeReplacement);
  assert.ok(scanCodeSafety("scripts/autopilot/chunk-render.ts", addedUnsafe).some((h) => h.includes("rmSync")));
});
