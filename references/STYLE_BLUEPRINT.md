# STYLE BLUEPRINT — "Mỗi Tối Một Chuyện" (v24 Cinema 2D-on-3D Pipeline)

> Reverse-engineered from 20 viral 2D-on-3D storytelling Shorts (`mromidev/claude-animated-shorts` frames + `STYLE_BIBLE.md` + `reports/*`), 6 benchmark channels (`@RicksClips3000`, `@zackdfilms`, `@ThreeDSeries`, `@binfilmk3`, `@chunverseclips`, `@GiaoSuBut`), `All Skils` (`video-rick-clips-3d-stickman`, `video-fern-3d-noir-documentary`), `cinematic-skills` (`shot-director`), and full live audit of `@MoiToiMotChuyenOfficial` (all 18 uploads).

---

## 1. Visual Identity & World Geometry (2D Characters in Rich 3D Toon Worlds)

- **Character Rule (HARD LOCK):** ALWAYS render crisp **illustrated 2D characters (`characterStyle: "bean2d"`)** integrated into full 3D Three.js worlds with real depth, ground contact shadows, cast shadows, and directional scene lighting. NEVER use round plastic 3D dolls (`figurine3d`).
- **3D World Geometry & Outlines (`src/location3d/ink.ts`):**
  - Ink color: neutral near-black `#0b0a0c` (never washed-out gray).
  - Line widths scaled to output height (`pxScale = height / 1920`):
    - Depth-jump / silhouette edges: **3.0–3.2 px @1080p** near (`5 m`) thinning smoothly to **1.7 px** far (`85 m`), fading out by `280 m`.
    - Convex creases: **~0.58× silhouette width** (`~1.8 px @1080p`); suppress concave room-shell seams (`concaveGain: 0.42`) so walls/floors never draw dirty boxy outlines.
    - Character billboards & sky/smoke stay on `NOINK` layer so characters keep their own thicker drawn comic outlines (~4.6 px) with zero double-box artifacts.
- **Cel-Shading, Painted Textures & Material Readability (`src/location3d/shade.ts`, `cardshade.ts`):**
  - Painted plank seams, brick courses, tile grout, asphalt grain, and smooth sculptural foliage (no flat-shaded low-poly triangles on trees/bushes).
  - Signs & readable shopboards use unlit shaders so angled key lights never turn lettering muddy gray-blue.
  - Zero daylight neon glow strips on exterior skyscrapers; practical window/lamp glows reserved for dusk/night/interior pools.
- **2D Character Card Lighting (`src/location3d/cardshade.ts`):**
  - Characters receive real directional side wrap + up to 8 nearby practical `PointLight` pools (golden shop windows, streetlamps, neon, campfires) + silhouette inner rim light (strictly masked to solid fills so zero halo bleeds over ink outlines).
  - Non-ink darks are **never crushed pure black** — warm-lifted shadows in day/golden scenes, deep cobalt-violet shadows (`#1b2348`) in twilight/horror scenes.

---

## 2. Camera Choreography, Pacing & Depth of Field (`src/location3d/stage.ts`, `PostChain.tsx`)

- **Pacing Rhythm (Shorts 28–44s Sweet Spot):**
  - Proven by `@MoiToiMotChuyenOfficial`'s own top performers (`0:37` -> 9,247 views; `0:40` -> 4,794 views; `0:43` -> 2,250 views vs `0:59–1:08` -> 869–973 views!).
  - **10–13 shots per Short**, **2.4–3.8 seconds per shot**, **125–168 Vietnamese words total** (~3.6–4.0 words/sec with energetic Ngọc Huyền narration).
  - **Visual Change Every 2.0–3.5s:** Every shot > 2.6s automatically gets **≥ 2 camera set-ups** (angle/framing shift synced to an acting beat or clause break). **ZERO static holds > 2.5s** — every hold has a creeping dolly push-in or micro-orbit (`motion.dead == 0`, `motion.window == 0`).
- **Camera Grammar (`shot-director`):**
  - Ease-out kinetic bursts (fast launch over 8–10 frames decaying smoothly into a creeping push-in).
  - Mix at least 3 framings per Short (`wide`/`vast`, `full`, `medium`, `close`) + deliberate `camAngle` shifts (`eye`, `low` for threat/power, `high` for vulnerability, `ots` for dialogue, `dutch` tilt `±6°..10°` on shock/horror twists).
  - **Selective Optical Depth-of-Field (`PostChain.tsx`):** Enable crisp macro/cinematic background bokeh on `close` and `extreme` reaction/prop beats while keeping the hero subject capsule razor-sharp (`picture.sharp == 0`).
  - **Loop-Back Continuity:** Final shot matches Shot 0's location/lighting mood or snaps cleanly back to the opening hook image with zero spoken CTA so viewers re-watch immediately (>100% AVD).

---

## 3. Dynamic Lighting & Per-Beat Color Moods (`src/location3d/lights.ts`, `PostChain.tsx`)

Never stay flat or monochrome across an entire episode — shift lighting/grade with story beats:
- **Daylight / Relatable Everyday (`day`, `diorama_warm`):** Bright lifted midtones (target median Y' ~0.52–0.56), crisp warm sunlight + subtle cool sky fill, jewel-tone saturation (`grade: "golden_anime"` / `"warm"`).
- **Escalation / Golden Tension (`golden`, `sunset_crimson`):** Amber sun rim + violet-indigo shadows (never muddy brown).
- **Late-Night Horror / Mystery (`horror_moon`, `night`, `noir_detective`, `cyberpunk`):** Deep teal/indigo ambient shadows (`#162238`) contrasting sharply against warm sodium streetlamps / glowing shop windows / red warning lights — dread via atmosphere & shadows, **zero explicit gore** (monetization-safe).
- **Optical Framing:** Soft lens vignette (`corner/center ~ 0.84`) drawing eyes directly to the character's expression & prop. No heavy film grain that turns YouTube H.264 compression into mush.

---

## 4. Living Character Acting, Micro-Motion & 1:1 Prop Staging (`src/character/Character.tsx`, `faces.tsx`, `aim.ts`)

- **Continuous Micro-Life (Never Static Cardboard):**
  - Subtle rhythmic torso breathing (`1.8%` chest expansion), natural double-blinks, **active eye-saccade glancing** (eyes track co-stars, threats, or props), expressive brow/head recoil on beats, and **secondary hair/hoodie-string follow-through sway** lagging behind body velocity & jumps.
  - **Anticipation & Squash-and-Stretch:** Pose transitions (`shockJump`, `run`, `fall`, `dodge`, `backAway`, `shiver`, `point`) apply organic ease-out overshoot & vertical squash/stretch instead of stiff linear blending.
  - **Multi-Viseme Vietnamese Lip-Sync:** 5 distinct vowel/consonant mouth shapes locked tightly to measured word boundaries (`timeline.words`).
- **1:1 Narration-to-Action Truth (`zero-cost-agent.ts`):**
  - Every spoken physical verb triggers real locomotion or articulated prop contact (`swim`, `run` + `moveTo`, `fall` beat on cue word, `pickUp`, `openDoor`, `pressButton`, `handOver`, `crouchPick`).
  - Zero pointless constant arm-waving (`wave`, `armsUp`, `barricade`, `reachGlass` banned unless literally spoken).
  - Two-actor framing locked inside 9:16 safe bounds `x ∈ [0.28, 0.72]` with `≥ 0.24` gap; zero vehicle-stage collisions across all 3D open worlds; tabletop mugs/jars auto-snap onto stationary table surfaces.

---

## 5. Audio Architecture, Ngọc Huyền 48kHz Voice & Twist Silence (`scripts/tts.py`, `mix.ts`, `Video.tsx`, `master-audio.ts`)

- **Primary Narrator Voice (MANDATORY):** Native **48kHz VieNeu-TTS v3 Turbo — `Ngọc Huyền`** (fixed by pinning `tokenizers>=0.20,<1.0` + runtime tokenizer compatibility shim; fails closed instead of silently downgrading to robotic `edge-tts`).
  - **Ngọc Huyền 2.0 Voice-Cloning Ready:** Drop any clean 5–8s `assets/voices/ngoc-huyen-2.0.wav` clip (or `VIENEU_REF_AUDIO` env var) and `tts.py` automatically clones Ngọc Huyền 2.0 at 48kHz with denoising enabled!
  - **Emotion & Character Variety:** Supports inline VieNeu emotion cues (`[cười]`, `[thở dài]`, `[hắng giọng]`) and optional per-speaker secondary voices (`Thiện Minh`, `Hải Đăng`, `Quỳnh Anh`, `Mỹ Duyên`) on quoted dialogue lines.
- **Dynamic Mix & Pre-Twist Silence Drop:**
  - Music bed sits **-8.5 dB under speech** and blooms to **-4.5 dB in pauses** via look-ahead sidechain ducking (`Video.tsx`).
  - **0.55–0.75s Pre-Twist Silence Drop:** Right before the final twist shot (or explicit `silenceDrop: true`), music and ambience cut cleanly to near-silence (`0.04×`) for ~0.65s so the twist hits like a thunderclap!
  - **Mastering (`master-audio.ts`):** Integrated **`-14.0 LUFS ±0.2`**, **True Peak `≤ -1.5 dBTP`** (target `-2.0 dBTP`), **LRA `≤ 2.4 LU`**, 48kHz AAC 256k, zero clipping.

---

## 6. Burned-In Vietnamese Karaoke Subtitles & Packaging (`src/scene/KaraokeCaptions.tsx`, `zero-cost-agent.ts`)

- **Burned-In Animated Captions (Shorts Safe Zone):**
  - Active word-by-word karaoke highlight locked to exact `timeline.words` timestamps.
  - **≤ 2 lines (3–5 words per burst)**, bold Vietnamese geometric sans (`Be Vietnam Pro` / `Montserrat` / `DejaVu Sans`), crisp `#0b0a0c` thick outline + drop shadow.
  - Active spoken word pops slightly (`scale 1.08`) in electric yellow (`#FFE600`) — or crimson (`#FF4D5E`) on horror/shock keywords!
  - Placed safely at **`bottom: 24%–29%`, `left: 7%`, `right: 16%`** (100% clear of YouTube Shorts bottom caption/handle bar and right action column).
  - Companion `.srt` file still exported alongside every MP4.
- **Viral Packaging & Series Identity:**
  - Every episode generates **3 A/B title variants (≤ 60 chars, natural Vietnamese curiosity gap)**, SEO description, tags, pinned engagement question, and high-contrast 1280×720 / 9:16 cover frame.
  - Consistent recognizable Vietnamese series arcs: **Đêm Khuya** (late-night Vietnamese mystery/horror), **Sẽ Ra Sao Nếu?** (punchy 1-rule paradox), and **Cú Bẻ Lái Đời Thường** (relatable everyday twist like *Ngủ Quên Trên Xe Buýt* & *Tô Phở Không Có Thịt*).
