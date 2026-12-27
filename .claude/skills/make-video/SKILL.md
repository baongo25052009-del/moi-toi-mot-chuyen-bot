---
name: make-video
description: Turn one prompt (a topic, a "what if", "make shorts about why X", a fascinating true story) into a finished 60-second vertical short with 2D bean men in 3D locations, narration, music and sound effects. Checks which locations and props already exist and builds the missing ones from the reference set. Use whenever the user asks to make/create/generate a video, short, or story in this project.
---

# make-video: one prompt to finished short

The user gives a topic, such as "make shorts about why ships were painted like zebras". You write the story, make sure every place and object exists, run the engine, check the frames, and hand back the MP4.

## What every video is made of

Don't swap any of these unless the user asks.

| Part | What to use |
|---|---|
| Places and big objects | **3D + Blender 4.0.2 `.glb`**, from `locations/` and `public/models/` (18 sculpted textured models, 0 VND, no naked box skyscrapers `>= 10m`). |
| Characters & Crowds | **2D bean men** from `src/character/` (`PX_CHAR >= 2.65`, low-pose `safeHeldY <= -84` anti-sink clamp) + **16-archetype `Crowd3D`** (`216×336` single shared texture, `drawHairBack` before skin). |
| Narration | **VieNeu-TTS Ngọc Huyền 48kHz `+0%`** (pure untouched Vietnamese narration, Audio v6 Zero-Buzz `-14.0 LUFS`, `<= -2.0 dBTP`, `LRA >= 4.0 LU`, `0.65–0.72s` pre-twist silence drop). |
| Output Video | **Native `1080×1920` (720p/1080p → 1080p Lanczos + AMD CAS sharpening, `aq-mode=3`, `deblock=-1,-1`, BT.709 `tv`, CFR `60 fps` scene-cut-safe `minterpolate`)**. |
| Captions | **100% Vietnamese NFC burn-in karaoke captions** (`burnCaptions: true`, never split protected compound words). |
| Sound effects & Ambience | 62 SFX (`public/sfx/`), 10 stereo beds (`public/ambience/`), 6 music moods (`public/music/`). |
| Quality & Self-Training | **6-Layer Anti-Flaw Shield** (`npx tsx scripts/qa/anti-flaw-shield.ts`), `full-gate.ts` (30/60fps, bitrate floor, Whisper VI ASR w/ loanword aliases), `visual-pixel-qa.ts` (Laplacian sharpness `>= 120`), and closed-loop **`state/agent-training-memory.json`** (`scripts/autopilot/self-train.ts`). |

No paid APIs and no AI-generated video. 100% 0-VND stack.

The reference shorts (Ricks Clips, Fern, Nutshell, Zack D. Films, What If) set the measured numbers (`skills/ricksclips-style-shorts/reference/STYLE_NUMBERS.md`): how much the picture moves, CIELAB L/chroma, shadow hue, framing, and loudness. Never copy scripts, assets, or characters.

## Steps

1. **Load self-training memory first:** check `state/agent-training-memory.json` and `presets/evolution-briefs.json` (automatically injected into `zero-cost-agent.ts`). Never repeat banned clichés or proper-name spam — use vivid roles (`tên trộm`, `viên cảnh sát`, `ông trọng tài`, `lão thợ rèn`).
2. **Write the Vietnamese script** (`45–75s`, `195–240` words, 12–15 shots, cohesive 1–2 zone geography, exact prop continuity e.g. `vali` → `briefcase`, `shot.crowd` on every race/public scene).
2. **List what the story needs:** every place, every object that stands in a scene, and every item someone holds.
3. **Check what exists:** `npx tsx scripts/locations.ts --list`
4. **Build whatever is missing** (next section). Do this before storyboarding.
5. **Storyboard** as `stories/<kebab-title>.json`, one shot per 1 to 3 seconds of narration, so 14 to 24 shots.
6. **Check the storyboard:** `npm run check -- stories/<file>.json`. It takes two seconds and renders nothing. It prints one line per shot (set-ups, character size, world share, light, vast, beats) and the gate table. Fix every `FAIL`, then every `below stretch` you can.
7. **Check stills:** `npm run make -- stories/<file>.json --stills`, then look at `out/<slug>/stills/*.jpg` (one per camera set-up). Fix actors out of frame, wrong props, a face behind an object, and empty-looking shots. Repeat until it looks good.
8. **Check motion and light:** `npm run make -- stories/<file>.json --check`. It makes small test renders, measures motion, world share, light and shadow, and writes `out/<slug>/proxy-sheet.jpg`. Look at that sheet: is the first row strange, do the vast shots read as vast?
9. **Render:** `npm run make -- stories/<file>.json`, in the background because it takes several minutes. The output is `out/<slug>/<slug>.mp4`, and the run ends with the gate table. Exit code 2 means a floor gate failed and the video is not ready. Use `--preview` for a quick half-size version.
10. **Report:** tell the user where the MP4 is, the gate verdict (floor passed or not, how many stretch targets met, which missed), which new assets you created, any shot you'd improve, and the list under "STILL NEEDS A PERSON" from the gate table. Never say a video is good because the gates passed: they measure numbers, not taste.

## Building missing assets

| The story needs... | Exists? | Do this |
|---|---|---|
| A place | yes | Use it: `"location": "<name>"`. |
| A place | no | Create a new location. Follow the `make-location` skill. |
| An object that stands in a scene (fridge, boat, statue) | yes | Use it as a prop `type`. |
| An object that stands in a scene | no | Add a 3D object. Follow the `make-location` skill. |
| A small item someone holds (a wrench, a letter) | yes | Use it: `"holding": "<name>"`. |
| A small item someone holds | no | Add a 2D prop (below), or use a close one with `holdingLabel` if that reads clearly. |

**Always look at the references before making an asset.** Read the closest location in `locations/` and the closest object in `_objects.json`, then match their level of detail. After making a location, run `npx tsx scripts/locations.ts --stills --only=<name>` and compare `out/locations/<name>.png` with a reference still from `out/locations/`. Keep working until it looks like the same show.

Name assets for what they are (`kitchen`, `fridge`), never for the story. They stay in the library for later videos, so check for an existing one first and never make a near-duplicate.

**To add a 2D prop:**
1. Add its id to `PROPS` in `src/catalog.ts`.
2. Add a `case` for it in `drawProp` in `src/scene/props/Props.tsx`. The origin is bottom-center and it's drawn upward (negative y), in the same units as a bean man, who is 362 tall. Use the `s()` and `ln()` style helpers so it gets the same ink outlines.
3. If it's held, add a size to `HELD` in the same file.

## Script rules (learned from the reference shorts)

- **Line 1 is a paradox hook, stated as plain fact, with no intro.** Examples: "He bet his life savings on the slowest horse in the race." "They painted the jail cell pink." Never open with "Did you know" or "In this video", never greet, never name the channel.
- **Shot 0 shows the strange thing itself, in the first two seconds.** The paradox must be on screen, not only in the voice: the pink cell, the horse, the cloud over the soldier. Give shot 0 a prop or an effect, a strong pose and face, and a beat on an early word. Never a title card, an insert, an empty place, or a figure just standing and talking. The first word lands in the first quarter second.
- Structure:
  1. Hook.
  2. Setup and stakes ("Imagine you're…" or "It all started when…").
  3. Escalation, where someone mocks the hero in a short quoted line.
  4. A turning point or rhetorical question ("Wait, what?", "How is that possible?").
  5. **"You see,"** followed by the real explanation, ideally with an everyday analogy (soup, a phone sliding off a table).
  6. A twist or payoff as the very last line. End hard, with no outro and no call to action.
- Write in present tense, with short punchy sentences, concrete numbers ("exactly 15 minutes", "47 tiny scratches") and humor in the asides.
- Write for the ear: spell numbers the way they should be spoken when it matters ("five bucks").

## Storyboard rules

- Every shot's `say` is a slice of the script, and the slices together must equal the full script in order. Shots are timed by when their first word is spoken.
- **Change the shot every 1 to 3 sentences**, and vary framing: `vast` for scale, `wide` for establishing, `full`/`medium` for action, `close`/`extreme` for reactions and punchlines.
- **At least two `vast` shots per video** (one is the floor). `vast` draws the lead at 5.5% of the frame height in the whole landscape, on a crane move, then goes in to them. Use it where the story is about scale or loneliness: arriving somewhere, being outnumbered, giving up, the last line. With `"camera": "pullOut"` the shot ends on the vast picture instead, which is a strong ending. It needs an outdoor location and at least one actor.
- **Every shot uses a 3D `location`.** A flat `bg` has no light, no shadow and no distance, and fails the gates.
- Reactions are what sell it. Use `beats` to change expression or pose on a specific word, for example `{ "at": "winner", "expression": "surprised", "fx": "sparkle" }`. **At least one beat per shot.** The camera cuts to a new set-up on beats, so a beat is also an edit.
- Use `insert` graphics (map, chart, counter, document, phone, list, timeline, versus, bigtext) for the "You see," explanation beats. An insert is a card that floats in the upper part of the frame, over the location. Keep a character in the shot: they stand under the card and react to it. Never put an insert on shot 0.
- Keep the same character looking the same across the whole story, which means one `cast` entry per person. Give each character a distinct hero color.
- Put actors at `x` 0.25 to 0.75 so they stay in frame. Use `z` 0.3 to 0.6. Two-person shots use about x 0.35 and x 0.68, with the second actor facing `"left"`. Two people far apart need `full` or `wide`, because `medium` can cut one off.
- `quote: "<actorId>"` makes that actor's mouth move during a quoted line.
- Transitions: the default `fly` is right most of the time: inside one place the camera flies from one shot into the next and never stops; between two places it cuts and arrives still moving. Every frame stays sharp: nothing in the engine blurs the picture. Use `cut` or `flash` for punchlines, `iris` for "meanwhile…". `dissolve` is a plain 6-frame cross-fade; use it only for a passage of time.
- **No captions in the picture.** The engine burns no text into the video: captions are published as a separate SRT file. Do not add a caption layer.
- **Signs are for reading.** A sign (`"type": "sign"` or `"board"` with a `label`, a road sign, a board built into a location) is always shown whole, inside the safe zone (the central 860 x 1200 px, clear of the bottom 420 px and the right 200 px) and with nobody in front of it, or it is not in the picture at all. You do not have to stage for that: a sign your cast would stand in front of is moved by the engine (a low one steps in front of the legs, a tall one steps aside), and `npm run check` tells you where it went. What you control: give a sign a shot wide enough to show it (`wide` or `full`; in a `close` shot it is left out), and keep to one or two signs per shot. `npx tsx scripts/qa/signs.ts stories/<story>.json` lists every sign, every frame that spoils one and every bean the frame edge cuts; `npm run check` fails when there is any.
- **A shot without a place.** A shot with no `location` and no `bg` (or `"bg": "void"`) is not flat any more: it plays in the place of the shot before it, so an insert card floats over a lit world. Any other 2D `bg` stays flat and fails the light and shadow gates: use a `location`.
- **Vast shots.** Mark one or two shots `"framing": "vast"` yourself, where the story wants the world big. If the story has fewer than two, the engine picks wide shots and opens them vast (ends them vast with `"camera": "pullOut"`); `npm run check` shows which.
- Music moods: curious (default), warm, mystery, tense, upbeat, sad.

## In a 3D location

- **The camera edits the shot for you.** Every 0.9 to 2 seconds it takes a new set-up: another side, another height, one step tighter or wider, on a beat or at the start of a clause. Between set-ups it flies across in a third of a second, every frame of it sharp. You do not place cameras; you choose two things:
  - `framing` is the base size. Set-ups alternate between it and one step tighter. In a two-person shot the tighter set-ups look at the other person, for the reaction.
  - `camera` is how the camera drifts inside each set-up: `drift` (default) and `pushIn` are safe, `orbit` and the pans travel sideways, `pullOut` backs away, `static` barely moves, `crashZoom` slams in.
- The planner picks angles where a light source is in the picture (the sun, a lamp, a window) and nothing stands between the lens and the lead. `npm run check` shows what it chose for each shot; a shot marked `NONE` under light needs a lamp prop or another spot on the stage.
- Character size is capped so the place keeps at least 76% of the frame. Three people in one shot are drawn smaller than one. `close` and `extreme` work best with a single actor.
- `x` and `z` work as usual, and each bean man casts a real shadow from the location's sun.
- A prop whose `type` is in `locations/_objects.json` is drawn in 3D at real-world size, so `"scale": 1` on a car is a whole car. A 3D object can't show `label` text. If the same name is also a 2D prop, adding `label` or `glow` uses the 2D drawing instead.
- The camera frames the actors, not the props. A big prop off to one side will be out of frame, so use `wide` and keep the actor and prop close together.
- **Bean men are always drawn in front of 3D objects.** Put a 3D prop behind them with a lower `z`, or to one side. They can't stand behind a desk or sit in a car.
- `time` and `wall` do nothing, because each location has its own light. `tint` still works. If the story needs the same place at night, make a separate location such as `street_night`.

## Sound

Most of it is automatic:
- every place has its own stereo ambience under the shot (wind in a field, room tone, a battlefield);
- camera moves get a swish, walking gets steps, pose changes get a rustle, face changes and insert lines get a blip, and frame 0 gets a low hit;
- transitions, fx, pops, drops and inserts get their sounds as before;
- the music dips under the words and rises in the gaps;
- the voice is cleaned and compressed, the levels of all layers are set from their measured loudness, and the master lands at -14 LUFS with true peak under -2 dBTP.

Add `sfx` only for specific story moments such as a punch, cash, glass or a crowd. The ids are in `SFX` in `src/catalog.ts`. After a render, listen once: the gate counts sounds, it cannot tell whether they fit.

Narration needs internet. `--no-tts` skips it and estimates the timing, which is useful for checking stills offline.

## Schema (validated by zod in `src/schema.ts`; ids listed in `src/catalog.ts`)

```jsonc
{
  "title": "Why Sailors Carried Storm Oil",
  "music": "curious",            // curious | warm | mystery | tense | upbeat | sad | none
  "voice": "en-US-AndrewMultilingualNeural", "rate": "+22%",   // optional
  "cast": {
    "cook": { "color": "#ffffff", "outfit": "apron", "hat": "chef", "hair": "none" },
    "captain": { "color": "#21357a", "outfit": "uniform", "hat": "captain", "mustache": true, "build": "big" }
  },
  "shots": [
    {
      "say": "He poured cooking oil into the sea.",
      "location": "street",
      "framing": "full", "camera": "pushIn", "focus": "cook",
      "actors": [
        { "id": "cook", "x": 0.45, "z": 0.5, "pose": "hold", "expression": "smug", "holding": "bucket" },
        { "id": "captain", "x": 0.75, "z": 0.4, "pose": "crossed", "expression": "suspicious", "facing": "left" }
      ],
      "props": [{ "type": "barrel", "x": 0.15, "z": 0.3, "label": "OIL" }],
      "fx": ["dust"],
      "beats": [{ "at": "sea", "actor": "captain", "expression": "shocked", "zoom": 1.1 }]
    }
  ]
}
```

Field reference:
- **Character (a 2D bean man):**
  - `color`, `outfit`, `hair`, `hairColor`, `hat`, `hatColor`, `skin`
  - `tie`/`bowtie` (color), `badge`, `mustache`, `beard`
  - `glasses` (none, round, square, sunglasses)
  - `build` (normal, big, skinny, kid, tall)
- **Actor:**
  - Placement: `id`, `x`, `z`, `scale`, `facing` (front, left, right)
  - Acting: `pose`, `expression`, `talking`, `flip` (tumbling)
  - Holding: `holding` (a 2D prop), `holdingLabel`
  - Movement: `enter` (none, left, right, pop, drop, fade), `exit` (none, left, right, fade), `moveTo` (an x to walk to)
- **Prop:**
  - Placement: `type` (a 2D prop or 3D object), `x`, `z`, `y` (lift in px, e.g. 196 = on a desk), `scale`, `rotate`, `count` (repeat in a row)
  - Look: `color`, `label` (text on signs, boards, boxes, screens, doors, cans), `glow`
  - Motion: `enter`, `float`
- **Shot:**
  - Narration and speaker: `say`, `quote`
  - Scene: `location` (3D, the default choice), or `bg`, `time`, `wall` (2D); `tint` for both
  - Contents: `actors`, `props`
  - Camera: `framing` (vast, wide, full, medium, close, extreme), `focus` (an actor id or `"prop:N"`), `camera` (drift, pushIn, pullOut, panLeft, panRight, panUp, panDown, static, crashZoom, orbit)
  - Effects and sound: `fx[]`, `beats[]`, `sfx[]`, `insert`, `transition` (fly, cut, flash, whip, iris, zoom, dissolve)
- **Beat:** `at` (a word in this shot, or seconds), `actor`, `pose`, `expression`, `fx`, `sfx`, `zoom`
- **Insert:** `type`, `title`, `lines[]`, `value`/`from`/`prefix`/`suffix` (counter), `data[]` (chart), `highlight`, `color`

Poses, expressions, outfits, hats, fx and sfx are all listed in `src/catalog.ts`. Read it before writing a story and use only those ids.
