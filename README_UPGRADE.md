# Animation engine upgrade — code checkpoint 2026-11-14

Source checkpoint received from Muse: ZIP SHA256
`f6a8bb76d03dcc5b0074aef49d94600fc95f657c23d56cf43013d3031f9b1c2f`.
This is an upgrade of that engine, with the existing renderer and drawing style.
The package contains code, synthetic test fixtures, a patch and verification logs.
Real episode stories, voice, transcripts and assets remain in Muse.

## Apply to the frozen engine

Back up the engine code. In its root, run `git apply --check upgrade.patch`, then
`git apply upgrade.patch`. The patch is relative to the supplied checkpoint.
Alternatively merge the `engine/` source files at the same relative paths; keep
the existing stories/, locations/, public/ and output directories.
Compare baseline hashes before replacing code that was changed after export.
Do not copy old output/chunks into a new render directory.

Run `npm ci --ignore-scripts`, `npm run typecheck`, then `npm test`.
Node 20.11+ is required by the engine's existing import.meta APIs; Node 22+ is
preferred. Runtime dependencies and image quality settings remain pinned.
The only added dependency is @types/react-dom 19.1.6 for component verification.
This patch keeps Zod 3.25.76; it does not claim to resolve the existing Remotion
CLI warning about Zod 4. Direct bundling and TypeScript compile were checked.

## What changed

| Source | Behavior |
| --- | --- |
| schema.ts, timeline.ts | Unknown animation fields fail instead of disappearing. Missing beat phrases and out-of-shot beats fail. Exact narration tokens align cumulatively; imperfect ASR is marked approximate. Real voice cannot silently use estimated timings. Beats are sorted chronologically. Duration follows the word clock plus the existing tail; no 50/60-second cap. |
| actorState.ts, build.ts, rigFrame.ts, Character.tsx | Renderer and checker share the actual build, pose blend, facing, walk delay, entrance, actor scale and hand transform. liePull stays lying, including camera framing and shadow. |
| actor.grip, rigFrame.ts, ContactHand | Right wrist follows an actual moving flat prop point. A visible hand grips the cloth edge. Out-of-arm-reach, hidden, repeated, floating, 3D or unsupported prop constraints fail explicitly. |
| propMoves.ts | Sparse keyframes retain prior channels, hold endpoints, reject duplicate times/nonfinite values/invalid scales. |
| partMotion.ts, Location3D.tsx | Curtain slides and fixed rotations hold their final state; waves return to rest. All transforms are pure functions of the voice clock. |
| targets.ts, aim.ts | Target resolves to an actual instantiated primitive with parent rotation/scale. Four projected corners replace an imaginary axis-aligned glass box. Pole length is constant through the shot; shortest-angle aiming and separate release intervals prevent merged strikes. Empty schedules stay still. |
| action-check.ts | Mandatory independent count, full narration coverage, actor/target validation, clause-local motion, contact/SFX ownership, physical hand proximity for transfers, blanket before/after and depth, bound curtain/signal/walk ordering. Unsupported or visually unproved evidence stays FAIL/PARTIAL. |
| make.ts, seal-candidate.ts, finalize.ts | Missing actions fail before TTS. --force cannot approve failed actions. Full render is an inspection candidate until visual/audio review tied to MP4/timeline/actions/code hashes. Finalize rechecks actions, actual media metrics and review; failed actions/technical gates, preview, stale review and estimated/no voice cannot be promoted. |
| render-env.ts, qa/frames.ts | One shared recursive bundle path; repeated calls reuse a bundle instead of deleting it under an active render. Cleanup preserves live processes. Still metadata is cached per timeline and pass. |

## Migrate the episode's action data

Every narrated clause must occur in the actions manifest, including context/state
clauses. Compound actions may share the exact same text/time window. Repeated
clauses need their own occurrence/time window. Action windows use absolute voice
seconds; beats and prop keys use shot-relative seconds. Location part animations
use absolute voice seconds. Never add chunk start to an already absolute Remotion
frameRange frame. A Sequence's local frame is relative to its own from.

Targets use `part:stable-id` or `path:0/1` through actual instantiated location
parts. Repeated copies use e.g. `path:0[1]/2`; ambiguous IDs fail. Add `id` on the
actual glass/curtain/arm primitive, not only on an unused object library entry.
Contact surfaces currently support a box's front face or a sign plane.

Example fragments (synthetic, not the episode's real narration):

```json
{
  "aim": { "actor": "worker", "surface": "part:window-glass", "target": [1, 3, -2], "poleScale": 2.3 },
  "actorGripExample": { "prop": 0, "point": [-140, 0], "from": 0, "to": 3 },
  "actionExample": { "sentence": 1, "text": "Three knocks.", "tIn": 1.2, "tOut": 2.4, "shot": 0, "actor": "worker", "action": "knock", "target": "part:window-glass", "count": 3 }
}
```

Put the grip object in the actor's `grip` field. Its point is in the actual flat
prop's SVG drawing coordinates. Configure a fixed poleScale suitable for the
long upstairs pole before rendering; never change length per strike. The old
`aim.target` is still the planner's initial reference and must match the real
glass placement. The final renderer/checker resolves the bound surface itself.
Move the actor/camera/prop when geometry fails; do not relax the checker to get
green labels. Multiple contacts need at least four frames and a visible release.

Handover rows: `actor` is receiver, `target` is `actor:<receiver>`, with explicit
`giver` and `prop`. Both hands must meet at the ownership change.
Blanket rows: `target: prop:N`, lie -> liePull, moving keys and an active grip
throughout the pull interval. Blanket must draw in front of the head.
Curtain rows: actual `target` plus `signalTarget` for the animated guest arm;
slide -> wave -> worker moveTo/moveDelay in the same narrated interval.
Yawns use the new animated `yawn` expression; armsUp alone is not a yawn.

## Render and finish

`npm run make -- stories/episode.json --check` checks the migrated contract.
`--draft` produces a full-quality inspection candidate despite action failures.
`--preview` remains an explicitly requested half-size diagnostic. Neither is a
final delivery. No image detail, texture, lighting, FPS or voice is lowered by
this upgrade. Use the existing sequential checkpoint renderer for low RAM.

After a chunk driver muxes the whole episode, give the output the name
`<slug>-candidate.mp4` inside the directory with its timeline.json/board.json and
run:

```sh
npm run seal -- out/episode/episode-candidate.mp4 out/episode stories/episode.actions.json
```

`make` and `seal` deliberately exit 2 while a candidate awaits review. Keep the
true process status; do not mask it with `| head` or call it a completed video.
Inspect the exact MP4, full audio, phone-size framing, every required contact
frame and before/after sequence. Complete review-template.json with actual
observations. Do not fill it from timeline labels or these test results.

```sh
npm run finalize -- out/episode stories/episode.actions.json out/episode/review.json
```

Only this command writes the final `<slug>.mp4` and delivery.json, preserving a
previous output copy. A PARTIAL structural check may be resolved only by the
explicit recorded visual/audio inspection; a structural FAIL cannot be waived.
Changes to code/timeline/actions/video invalidate the review and require a new
render/review. This is an operational check, not an autonomous vision model or
a tamper-proof security boundary. Measured audio energy is never proof that
speech, SFX audibility or meaning is correct.

## Verification and remaining work

The supplied verification logs record 37 passing regression tests, successful
TypeScript compile and clean Remotion bundle. Negative tests exercise real
functions and CLI exits: missing manifest with --force returns 2; an empty
action contract returns 1; bad geometry/ownership/motion/timing fails; stale
review, preview and corrupt media cannot approve a final.

Component SVG frames generated through the real Character/drawProp/shared grip
math were rasterized and visually inspected: lying pose persists, wrist follows
the moving edge and the blanket moves over the face. These are component checks,
not a full episode or a Story/WebGL/audio validation.

Local full Story/WebGL smoke rendering was attempted and stopped at Chromium
launch: `socket() failed: Operation not permitted`. No workaround weakened the
host restrictions. Run `node --import tsx tests/render-smoke.ts` in Muse's render
environment (optional BEAN_CHROME for installed Chrome), compare decoded pixels
of still-90.png and frame 90 in the separately rendered [89,91] chunk, and inspect
the generated sequence. The task is not finished by green unit tests: migrate
the real episode, render the key clips, inspect them, then finish the whole MP4.
Keep the current voice, transcript, selected graphics, 1080x1920/30fps, no
subtitles, no fixed duration cap and no publishing. Other paused episodes stay
paused. Continue the existing job; do not create duplicate heavy renders.
