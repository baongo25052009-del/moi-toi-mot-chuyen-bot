# Quality gates

Every video this engine makes is measured against two levels.

| Level | Meaning | What happens when it is missed |
|---|---|---|
| **FLOOR** | The level of the reference channel, Ricks Clips (@ricksclips3000). These are **minimums**, not targets. | `npm run make` stops with exit code 2. The video is not ready to publish. |
| **STRETCH** | Above the reference channel. This is what every video aims for. | Reported in the gate table. Fails the run only with `--strict` (exit code 3). |

The floor was calibrated by measuring nine Ricks Clips shorts with the same code that measures our videos
(`npm run gate -- --refs`, with the shorts in `references/`). All nine pass every floor gate that can be measured from an MP4.
The four videos the engine made before this upgrade failed four of them (`motion.median`, `motion.dead`, `motion.window`, `sound.peak`).

The references are used for **numbers only**: how much the picture moves, how loud the sound is. Scenes, topics,
characters and drawing style stay our own (2D beans in low-poly 3D places).

## The nine floor gates

| # | Gate | Floor (minimum) | Stretch (target) | How the engine produces it | How it is checked |
|---|---|---|---|---|---|
| 1 | Median per-second image change | ≥ 10 % | ≥ 17 % | The camera takes a new set-up every 0.85 to 1.9 s and drifts inside each one (`src/timeline.ts` `planSetups`, `src/location3d/stage.ts`) | Measured on the finished MP4 (`motion.median`) |
| 2 | Seconds below 1 % change | 0 | quietest second ≥ 4 % | Same rig: no set-up is ever still. Wind, cloud shadows and idle acting move the picture between camera moves | Measured on the MP4, on whole seconds and on windows starting every 1/6 s (`motion.dead`, `motion.window`, `motion.min`) |
| 3 | Loudness | −14 LUFS ±0.4 | ±0.2 | The master measures the encoded file and corrects until it lands (`scripts/master-audio.ts`) | Measured on the MP4 (`sound.lufs`) |
| 4 | True peak | ≤ −1.5 dBTP | ≤ −2 dBTP | 4x-oversampled limiter, then the ceiling is lowered by whatever the AAC encoder added | Measured on the MP4 (`sound.peak`) |
| 5 | Loudness range (LRA) | ≤ 3.5 LU | ≤ 2 LU | Voice compressor, music that rides under the words and rises in the gaps, then a fader-rider on 3 s loudness | Measured on the MP4 (`sound.lra`) |
| 6 | World share of the frame | ≥ 70 % | ≥ 75 % in the emptiest moment, ≥ 85 % in the median shot | Character size is capped from the number of characters and the insert (`sizeCap`). Inserts are small cards, never full-screen | Predicted from the layout before rendering, then measured on test renders (`world.env`, `world.envMedian`) |
| 7 | A visible light source and shadows in every shot | 0 shots without | shadows cover ≥ 6 % of the median shot | Suns sit low and in front of the camera; a sun that stands where no camera could show it is moved there when the place is loaded, and the check says so (`src/location3d/sun.ts`). The camera planner shows the sun, a lamp or a window in one set-up of every shot. A shot without a place of its own (`void`) plays in the place of the shot next to it. Real shadow maps | Light: counted on a test render that shows only light sources. Shadow: difference between a render with and without shadows (`light.source`, `light.shadow`) |
| 8 | At least one shot with the character small inside a vast world | ≥ 1 shot, lead ≤ 10 % of the frame height for ≥ 0.8 s | ≥ 2 shots, lead ≤ 6 % | `"framing": "vast"` puts the lead at 5.5 % of the frame height, 30 m back, on a crane move. A story that asks for fewer than two vast shots gets them from the engine: a wide shot of its choice opens on a vast establishing set-up, or ends on it when its camera pulls out (`src/timeline.ts`) | Computed from the camera plan (`world.vast`, `world.small`) |
| 9 | Hook: a strange image in the first 2 seconds, no greeting, no intro logo | 0 rules broken, picture changes ≥ 1 % in each of the first two seconds | ≥ 12 % and ≥ 15 %, first word within 0.25 s, 2 set-ups in 2 s | The first shot gets faster set-ups; a hit and a whoosh land on frame 0; there is no intro card anywhere in the engine | Rules checked on the story (`hook.rules`), motion measured on the MP4 (`hook.second0`, `hook.second1`) |

"Strange" itself cannot be measured. See [What still needs a person](#what-still-needs-a-person).

## The picture rules (floor, set by the channel)

These four are not taken from the reference channel. They are rules of this channel, and they are floors like the nine above.

| Rule | Floor | How the engine produces it | How it is checked |
|---|---|---|---|
| **Every frame is sharp.** No transition, no camera move and no framing blurs the picture | 0 blurred frames | There is no blur left in the picture pipeline: no motion smear on camera moves, no soft background in close set-ups, no blur under an insert card, no blurred slide between shots, and the 3D picture is drawn pixel for pixel (`src/location3d/Scene3D.tsx`, `src/scene/Scene.tsx`, `src/Video.tsx`). A cross-fade is a plain 6-frame fade of two sharp pictures. Between two places the camera cuts and arrives still moving | Measured on the finished MP4: a frame less than half as sharp as the frames before and after it counts as blurred (`picture.sharp`) |
| **A sign is whole, inside the safe zone and uncovered, or not in the picture at all.** The safe zone is the central 860 x 1200 px of the 1080 x 1920 frame, minus the bottom 420 px and the right 200 px: x 110 to 880, y 360 to 1500 (`SAFE` in `src/theme.ts`) | 0 frames with a spoiled sign | The camera planner knows every sign: every 3D sign of the place, at any distance, and every sign the story puts up (a labelled board or sign, a 3D sign object). **A sign of the story that its own cast would cover is moved before any camera is planned**: a low sign steps forward and stands in front of the legs of the cast, a tall one steps aside to the nearest free stretch of the stage. Then, for every set-up, the planner searches angle, aim and distance (the framing asked for; the whole group; framings made to measure for cast and signs; a step back; as a last resort a wider range of angles) until no sign is cut by the frame edge, outside the safe zone, or behind a bean, a prop or a card. For a sign of the place the whole cast may also step aside, staying on its ground (a track, a path) unless a floor gate is at stake. A flight that would drag a sign through a bad position becomes a cut, and the camera arrives still moving. **The last resort:** a sign of the story that no camera of a set-up can show whole is left out of that set-up, and comes back in the next (`src/location3d/stage.ts`, `src/fx/insertLayout.ts`) | Every frame of the camera plan, with the same projection the render uses (`picture.signs`; `npx tsx scripts/qa/signs.ts <story>` lists every sign) |
| **A bean is in the picture or out of it.** In a held picture a bean is either in (head and trunk whole inside the frame; the bottom edge may cut the trunk: that is a waist shot) or out (nothing of it shows: not a hat brim, not a hand, not the plate it holds). While the camera travels between two pictures, and while a bean walks in or out, the edge may cut it | 0 held frames with a cut bean | The same search: a camera that cuts a bean loses to every camera that does not. When the lead alone cannot be framed without cutting a neighbour, the camera frames the group | Every held frame of the camera plan (`picture.beans`; listed by `scripts/qa/signs.ts`) |
| **Nothing is burned into the picture.** Captions are published as a separate SRT file | no caption layer | `src/Video.tsx` has no caption layer and `src/captions/` is gone. The picture typeface for signs, cards and shirt numbers is loaded by `src/font.ts` | By construction. Do not add a caption layer |

A sign here is lettering of 60 cm or more: a board, a road sign, a labelled sign prop. A stencil on a crate or a label on a cup is decoration and is not tracked. A sign drawn less than 12 px tall is a speck, not lettering, and counts as out of the picture.

The engine carries a story **as written**. It does not need the story to be staged for these rules: it moves a covered sign, borrows a place for a `void` shot, adds vast set-ups, moves an unshowable sun. Each of these is reported by `npm run check`, so nothing happens behind the author's back.

## Every gate

`npm run gate -- --doc` prints this table from `scripts/qa/gates.ts`, which is the single source for the numbers.
"Measured from" says where the value comes from: the finished MP4, the storyboard (the camera plan and the story JSON), or the small test renders.

<!-- gates:start -->
| Gate | Measured from | Floor (minimum, Ricks level) | Stretch (target, above Ricks) | Ricks, measured |
|---|---|---|---|---|
| **Motion** | | | | |
| Median per-second image change `motion.median` | mp4 | ≥ 10 % | ≥ 17 % | 13.5 .. 19.3, median 16.5 |
| Seconds below 1% change `motion.dead` | mp4 | 0 s | — | 0 |
| One-second windows below 1%, starting on any sixth of a second `motion.window` | mp4 | 0 | — | 0 |
| Quietest second `motion.min` | mp4 | — | ≥ 4 % | 2.3 .. 4.7, median 3.9 |
| 10th-percentile second `motion.p10` | mp4 | — | ≥ 9 % | 6.6 .. 10.7, median 8.6 |
| Median frame-to-frame change between cuts `motion.flow` | mp4 | — | ≥ 2.7 % | 1.8 .. 3.4, median 2.6 |
| Frozen frames `motion.still` | mp4 | — | ≤ 1 % | 0.3 .. 6.8, median 1.3 |
| Longest time without a new set-up, beat or cut `motion.hold` | storyboard | — | ≤ 2.5 s | cannot be measured from an MP4 |
| **Picture** | | | | |
| Blurred frames (less than half as sharp as the frames before and after) `picture.sharp` | mp4 | 0 | — | 0 .. 15, median 2 on 19 animated videos, with the first version of this measure, which counted white flashes too |
| Frames with a sign cut by the frame edge, outside the safe zone or covered `picture.signs` | storyboard | 0 | — | cannot be measured from an MP4 |
| Signs of the story never shown whole in their shot `picture.signsShown` | storyboard | — | 0 | cannot be measured from an MP4 |
| Set-ups that leave a sign of the story out (no camera could show it whole) `picture.signsLeftOut` | storyboard | — | 0 | cannot be measured from an MP4 |
| Held frames with a bean cut by the frame edge (head or trunk) `picture.beans` | storyboard | 0 | — | cannot be measured from an MP4 |
| **Sound** | | | | |
| Integrated loudness `sound.lufs` | mp4 | -14 ±0.4 LUFS | -14 ±0.2 LUFS | -14.2 .. -14.0 |
| True peak `sound.peak` | mp4 | ≤ -1.5 dBTP | ≤ -2 dBTP | -2.4 .. -1.9 |
| Loudness range (LRA) `sound.lra` | mp4 | ≥ 4 LU | ≥ 4.5 LU | 4.0 .. 11.0 LU (cinematic dynamic range) |
| Bed under the voice (5th-percentile momentary loudness) `sound.bed` | mp4 | — | ≥ -18 LUFS | -18.6 .. -17.5, median -18.2 |
| Quietest moment (no dead air) `sound.air` | mp4 | — | ≥ -22 LUFS | -27.9 .. -22.4, median -24.3 |
| Stereo width (side over mid) `sound.width` | mp4 | — | ≥ -22 dB | -32.2 .. -22.7, median -27.9 |
| Sound cues per minute `sound.cues` | storyboard | — | ≥ 45/min | cannot be measured from an MP4 |
| Different sounds used `sound.palette` | storyboard | — | ≥ 14 | cannot be measured from an MP4 |
| **World** | | | | |
| World share of the frame, emptiest moment of the emptiest shot `world.env` | proxy | ≥ 70 % | ≥ 75 % | cannot be measured from an MP4 |
| World share of the frame, median shot (average over the shot) `world.envMedian` | proxy | — | ≥ 85 % | cannot be measured from an MP4 |
| Shots with the lead small inside a vast world `world.vast` | storyboard | ≥ 1 | ≥ 2 | cannot be measured from an MP4 |
| Smallest the lead gets, of the frame height `world.small` | storyboard | ≤ 10 % | ≤ 6 % | cannot be measured from an MP4 |
| Different places `world.places` | storyboard | — | ≥ 3 | cannot be measured from an MP4 |
| Picture detail `world.detail` | mp4 | — | ≥ 3.2 % | 2.2 .. 3.7, median 3.1 |
| Colourfulness `world.colour` | mp4 | — | ≥ 75 | 56 .. 91, median 75 |
| **Light** | | | | |
| Shots with no visible light source `light.source` | proxy | 0 | — | cannot be measured from an MP4 |
| Shots with no visible shadow `light.shadow` | proxy | 0 | — | cannot be measured from an MP4 |
| Shadow share of the frame, median shot `light.shadowShare` | proxy | — | ≥ 6 % | cannot be measured from an MP4 |
| **Hook** | | | | |
| Hook rules broken (greeting, logo, title card, nothing happening) `hook.rules` | storyboard | 0 | — | cannot be measured from an MP4 |
| Image change in second 0-1 `hook.second0` | mp4 | ≥ 1 % | ≥ 12 % | 4.3 .. 32, median 10.1 |
| Image change in second 1-2 `hook.second1` | mp4 | ≥ 1 % | ≥ 15 % | 4.6 .. 34, median 14.4 |
| Time until the first spoken word `hook.voice` | storyboard | — | ≤ 0.25 s | cannot be measured from an MP4 |
| Camera set-ups in the first two seconds `hook.setups` | storyboard | — | ≥ 2 | cannot be measured from an MP4 |
| **Story** | | | | |
| Story rules broken (no turn, no explanation, call to action, soft ending) `story.rules` | storyboard | — | 0 | cannot be measured from an MP4 |
| Acting beats per shot `story.beats` | storyboard | — | ≥ 1 | cannot be measured from an MP4 |
| Camera set-ups per minute `story.setups` | storyboard | — | ≥ 36/min | cannot be measured from an MP4 |
<!-- gates:end -->

Stretch targets with a Ricks measurement next to them sit above the Ricks median. Stretch targets marked
"cannot be measured from an MP4" are our own targets: there is no storyboard for a reference video to compare against.

## How to run the checks

```bash
npm run make  -- stories/my-story.json           # everything: checks, render, sound master, gate. Exit code 0, 2 or 3
npm run make  -- stories/my-story.json --check   # checks only, with motion measured on test renders. No full render
npm run check -- stories/my-story.json           # storyboard check only (seconds, no rendering). Lists what the engine did on its own
npx tsx scripts/qa/signs.ts stories/my-story.json   # every sign and every bean, on every frame of the camera plan
npm run proxy -- stories/my-story.json --motion  # test renders only
npm run gate  -- out/<slug>/<slug>.mp4           # measure a finished video again
npm run gate  -- --refs                          # measure the reference shorts in references/
```

`npm run make` runs the checks in this order and stops at the first floor failure (pass `--force` to render anyway):

1. **Storyboard check** (`scripts/qa/preflight.ts`, no rendering). Runs the same camera planner as the render, so the sizes,
   angles and lights it reports are the ones the video will have. It also checks every sign and every bean on every frame of the
   plan, and lists what the engine did on its own to carry the story as written. Writes `out/<slug>/board.json`.
2. **Test renders** (`scripts/qa/proxy.ts`, quarter size, two frames a second, and at least one frame of every camera set-up). Four passes of the same frames:
   the picture, a matte (everything that is not world in white), a lights pass (only what emits light), and the picture without shadows.
   Writes `out/<slug>/proxy.json` and `out/<slug>/proxy-sheet.jpg`. Skip with `--no-proxy`; the world share is then the predicted one.
3. **Render**, then the **sound master**.
4. **Gate** (`scripts/quality-gate.ts`) on the finished MP4, together with the two reports above. Writes `out/<slug>/gate.json`.

The places are read from `locations/`. Set the environment variable `BEAN_LOCATIONS` to another folder to run any of these on a second set of places.

## How each number is defined

**Image change.** The video is scaled to 90x160 grey. The change between two frames is the mean absolute difference, as a percent
of full scale. "Per-second change" compares frames exactly one second apart. A second below 1 % is dead. "Flow" is the same
measure between neighbouring frames, with cuts left out. "Frozen" is a frame that differs from the one before by less than 0.15 %.

**Loudness.** EBU R128 through ffmpeg: integrated loudness, loudness range and true peak of the encoded AAC track.
"Bed" is the 5th percentile of momentary loudness: how full the mix stays between words. "Air" is the quietest moment.
"Width" is side energy over mid energy.

**World share.** The share of the frame that is place: ground, sky, buildings, plants, props, weather. Characters,
insert cards and overlay effects are not world. Predicted as `1 − 0.44 × size² × characters − insert`, then measured from the matte pass.

**Blurred frame.** The sharpness of a frame is the mean strength of its fine detail at 270 x 480. A frame counts as blurred when it is
less than half as sharp as the frames a moment before it AND a moment after it (4 to 14 frames away on each side). A cut does not
count (one side matches), nor does a calm picture (both sides match), nor a white flash or a fade to black: a frame brighter than the
pictures on both sides of it, or darker than both, has lost contrast, not sharpness. (Before flashes were told apart, the measure found
0 to 15 such frames per video on the 19 animated reference videos, median 2.)

**Spoiled sign.** In each frame every sign is in one of five states: out of the picture; safe (whole, inside the safe zone, nothing in front);
cut by the frame edge; whole but outside the safe zone; covered. The last three are spoiled. The planner works 14 px stricter than the
check (26 px in a shot with an impact shake), so the hand-held wobble of the camera cannot push a sign over a line.

**Cut bean.** Two boxes per bean. The small one holds head and trunk (184 drawing units wide, from the top of the head down to 30 % of the height).
The large one holds everything that can show: the widest reach of the pose, the hat, and what the bean holds. A bean is **in** when the small box
is inside the frame (the bottom edge may cross it below the chin). It is **out** when the large box is outside the frame. Anything else is **cut**.
Frames in which the camera travels (a flight between set-ups or shots, the opening dive, the nine frames after a cut) and frames in which the
bean walks in, walks out or tumbles are not counted.

**Sign left out.** A set-up in which a sign of the story is not drawn, because every camera the planner tried would have shown it cut, covered or
outside the safe zone there. It is a stretch gate (`picture.signsLeftOut`, target 0): allowed, reported, and a hint that the shot is too tight for its sign.

**Light source.** A shot has one when, in at least one sampled frame, pixels that emit light (the sun's disc, a lamp, a lit window,
a screen) cover 0.03 % of the frame or more, about ten pixels of the test render. The lights pass turns every lamp off and keeps only emitters, so a bright wall does not count.

**Shadow.** A shot has shadows when turning the shadows off changes 0.3 % of the frame or more in at least one sampled frame.
"Shadows" are the cast shadows of the sun, the cloud shadows on the land, and the shaded flank of the beans and props.

**Vast.** The lead is drawn at 10 % of the frame height or less for 0.8 s or more. The lead is a bean 1.7 m tall; at 5.5 % the frame shows 31 m of world top to bottom.

**Hook rules** (all on shot 0): no greeting or warm-up opener ("hi", "welcome", "in this video", "did you know"…), no talk about the channel,
no insert or title card, not an empty place, narrator speaks within 0.6 s, and at least two things that make the picture unusual
(a prop, an effect, a pose other than standing or talking, a strong face, an early beat, a vast or close framing, a crash zoom or orbit, three or more characters).

**Story rules** (stretch only): a turn word in the first 60 % ("but", "until", "except", "turns out"…), no call to action in the last line,
a beat or effect on the last shot, no shot over 6 s or over 24 words, at least one insert.

## What the engine does to stay above the floor

| Area | Before | Now |
|---|---|---|
| Camera | One slow push per shot from the location's fixed front view | A planned set-up every 0.85 to 1.9 s: different side, height and distance each time, chosen so a light source is in frame and nothing blocks the lead. Fast flights between set-ups, and between shots in the same place (`fly` transition), every frame of them sharp; a cut with an arrival move between two places. Signs and faces are never cut by the frame edge. The video opens on a dive into the first set-up |
| Sizes | `extreme` drew the bean at 99 % of the frame height | Capped so the world keeps 76 % of the frame; `vast` framing added |
| World | Static sky and scenery | Sun disc and halo, drifting clouds, cloud shadows on the ground, wind in plants, sun flare and bloom on lamps, ink marks drawn on the ground (grass blades, pebbles, cracks), heavier ink outlines |
| Light | Sun behind the camera, never seen. Beans drawn flat, unlit | Sun low and in front in every outdoor place; long shadows towards the camera; picture lights and sconces in the gallery. The beans are drawn clean, as in the original engine (the shading filter of an earlier version is gone). A place whose sun cannot be shown gets it moved (see gate 7) |
| Inserts | Card over 44 % of the frame on a dimmed world | Card within 17 % of the frame, world never dimmed, characters stay on screen |
| Sound | Mono, fixed gains, single-pass loudnorm, peaks at −0.8 dBTP, 2 to 7 dead-quiet moments | Stereo music and ambience beds per place, voice chain, levels set from measured loudness, automatic cues on camera moves, steps and acting, mastered to −14 LUFS / under −2 dBTP / range near 2 LU |
| Staging | A prop stood where the story put it, whoever stood in front | A sign the cast would cover steps forward or aside; a `void` shot plays in the place next to it; a story without vast shots gets two; a bean is whole or out of the picture |
| Checks | None | Storyboard check, sign and bean check on every frame of the plan, test renders, gate on the MP4, with exit codes |

## What still needs a person

A program can confirm that the numbers are right. It cannot confirm that the video is good. After a render, look and listen for:

| Check | Why a program cannot do it | Where to look |
|---|---|---|
| The first image is actually strange | The hook rules only prove something unusual is on screen, not that a viewer stops scrolling | First two seconds of the MP4; first row of `proxy-sheet.jpg` |
| The vast shot reads as vast | The size is measured; whether the place feels big depends on what is in it | The vast shots in `proxy-sheet.jpg` |
| The light source reads as one | Bright pixels are counted; a white blob would pass | Any shot the report lists with a small light share |
| Shadows read as shadows, indoors too | The measure is the difference between the picture with and without shadows. Indoors the whole shaded room counts (about half the frame), so a shot can pass without a clear shadow edge in view | The indoor stills from `npm run make -- <story> --stills` |
| Insert cards land on the right word | Card timing is not checked against the narration. A `counter` can reach its last number before it is spoken | Every shot with an `insert` |
| Every sound fits the picture | Cues are counted, not judged | Listen once with headphones and once on a phone speaker |
| The mix: voice clear over the music, no pumping | Loudness numbers do not hear masking or pumping | Whole video |
| The story is clear, surprising and funny | Structure is checked, taste is not | Whole video |
| Nothing blocks a face, no camera inside an object | The planner tests the line to the lead's chest and feet, not every pixel | `npm run make -- <story> --stills` gives one still per set-up |
| Every sign can be read at the size it is shown | The check knows where a sign is, not how legible it is | Every shot with a sign: `npx tsx scripts/qa/signs.ts <story>` lists them |
| Every transition is sharp when stepped through frame by frame | The measure finds a blurred run; one slightly soft frame can slip past it | The frames around every shot change |
| A moved sign still makes sense where it stands | The engine moves a sign the cast would cover; it does not know what the sign belongs to | `npm run check` lists every moved prop; look at the stills of those shots |
| Beans do not hide each other | Beans that stand in a row overlap when the camera looks from the side. It is scored as a flaw, not forbidden | Shots with two or three beans, when the light forces a side view |
| The moved sun suits the place | A sun that could not be shown is put low and in front. The place gets long shadows and a warm, back-lit look | The first still of every place the check prints a sun note for |

## Limits to know about

- Shots on a flat 2D background (`"bg"`) have no real light, shadow or distance. They are counted as failing gates 7 and 8. Use a 3D `"location"`.
- The world share from the storyboard check is a prediction. The measured value comes from the test renders; if you pass `--no-proxy` only the prediction is used.
- The test renders sample two frames a second. A shot shorter than half a second can fall between samples and is then reported with no samples.
- `proxy-sheet.jpg` is built from those sampled frames. Some of them land in the middle of a flight between two set-ups: sharp, but not a composed picture. Judge composition on the stills (`--stills`, one per set-up), not on that sheet.
- The sign check works on boxes: a bean is a box a little larger than its drawing, a sign is the box of its face. It is strict on purpose. It does not know legibility, and it does not track lettering under 60 cm (a stencil on a crate).
- The camera planner is slower when a shot has signs: it tries more angles, distances and places for the cast. Planning a whole story takes seconds, in a place crowded with objects (the wheat belt) up to a minute, once per run and once per render process.
- A sign that changes between "in the picture" and "out of it" can only do so on a cut: any flight between the two would show it cut by the frame edge on the way. In a place with signs the camera therefore cuts more often inside a shot (it arrives still moving after every cut).
- One light source and a sign straight behind the stage leave little room. The sun is in the picture only from cameras that look within 13° of it (the frame is narrow), and from a low angle; a sign at head height behind the cast is whole only from high up, or out of the picture from far round the side. In such a place most pictures are taken from the sun's side or from straight opposite. Raising the sign above the heads (2.2 m and up), moving it off the centre line, or adding a lamp gives the camera its freedom back.
- A 2D background other than `void` (`hospital`, `ocean`, ...) stays flat: such a shot has no light source and no shadow to measure, and fails gates 7 and 8 as before. Only `void`, which is no place at all, borrows the place of its neighbour.
- The story and hook rules are word lists and counts. They catch the common mistakes, not all of them.
- Calibration is nine shorts from one channel. If the reference set changes, run `npm run gate -- --refs` and update the numbers in `scripts/qa/gates.ts`.
