# BEANMEN v4.1 — FULL VIDEO-MAKING CODE (snapshot 2026-12-01 17:57 +07)

This is the COMPLETE current code that makes the videos (Remotion + Three.js,
Beanmen animation engine, production version v4.1, verified READY 2026-11-12).
Base = production engine `engine-test/new4-followup`, overlaid with the latest
graphics fixes from the B02 test copy `gfx_b02_ref3` (rounds 1–4, 2026-12-01).

## What is inside

- `src/` — all source. Graphics code is in `src/location3d/`:
  `Location3D.tsx`, `Scene3D.tsx`, `shade.ts` (two-tone shading),
  `ink.ts` (outline pass, incl. the depth-texture fix so outlines do not draw
  over characters), `lights.ts`, `sun.ts`, `PostChain.tsx`
  (InkPass → Bloom → OutputPass), `schema.ts`, `stage.ts`, `BillboardProbe.tsx`.
- `locations/` — location JSONs (incl. `ben_xe_b02.json`, `duong_dem_b02.json`).
- `stories/` — story JSONs. `scripts/` — build/render/QA scripts.
- `public/` — REAL assets (SFX, music, ambience, voices, grain). 213 MB.
- `package.json` + `package-lock.json` — Remotion 4.0.541, Three.js 0.181.2,
  @react-three/fiber 9.4.0. Node v24.
- `QUALITY_GATES.md`, `README_UPGRADE.md` — gates + upgrade notes.
- `PROMPT_KHUYET_DIEM.md` — the FULL list of defects the owner has pointed out
  (houses that don't look like houses, doors that don't look like doors,
  flat sticker characters, empty frames, checkerboard floor, oversized caps,
  feet not touching the floor, hands not touching props, fake motion...).
  CHECK EVERY ITEM BY EYE before calling anything done.
- `upgrade-attempts-v5/` — v5 upgrade attempt files (NOT production):
  `BRIEF_ROUND5.md`, `VERIFICATION_ROUND5_2.md` (v5.1+v5.2 = NOT READY:
  `picture.signs` regressions on G24/Flight-1549), `character-code-v4.1.tar.gz`,
  `character-code-v4.1-ALL-IN-ONE.txt`, `beanmen-world-studio-12.html`.

## NOT included (reinstallable / not code)

- `node_modules/` (4.2 GB) — run `npm ci` from `package-lock.json`.
- `out/` — rendered video outputs (928 MB), not code.
- `.git/` — history.

## How to run

1. `npm ci`
2. Font server must run on `https://127.0.0.1:443/montserrat.css`
   (see `engine-test/fontserver/` on the original machine; Chrome needs
   `--ignore-certificate-errors` via `chrome-wrapper.sh`).
3. Render stills first, check them BY EYE, then render full video.
   Renders are CPU (SwiftShader, no GPU). Keep 1 heavy render at a time.
4. Voice: Vietnamese voices (Hai Dang / Ngoc Huyen) come from VieNeu, NOT
   from this repo. English default voice is edge-tts Andrew.

## Known state (honest)

- The graphics are STILL UGLY by the owner's eye test (2026-12-01):
  houses read as flat boxes, doors as dark slabs, characters as flat stickers,
  frames 40–50% empty, checkerboard floor too dominant, driver cap oversized.
  Rounds 1–4 fixed: black-hole floor gone, two-tone shading, ink outlines with
  real depth, 3D bench/sign, billboard characters in-scene.
  The upgrade job: make the stills match Ricks Clips frames (reference frames
  in the original `kenh_youtube/graphics_compare/ref_real/`), then re-check
  against `PROMPT_KHUYET_DIEM.md`.
- Production is STOPPED (owner order 2026-12-01). Do NOT publish anything
  from this code without the owner's direct order.
- NEVER `rm -rf /tmp/remotion-webpack-bundle-*` while another lane renders.
- Concurrency changes ONLY parallel frame count, NOT picture quality.
