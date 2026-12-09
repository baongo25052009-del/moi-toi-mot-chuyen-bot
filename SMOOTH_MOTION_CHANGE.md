# Smooth-motion change to the v3 engine copy (new3) — Bệ Hạ order 20:07 +07 11/11

Bệ Hạ after watching the v3 preview clip: "không nhất thiết phải chuyển cảnh liên tục kiểu đó, chuyển cảnh không mượt, chuyển camera cũng chưa mượt".
This OVERRIDES the trending playbook's ≥38 picture changes / avg ≤1.5s rule for G22 and all later videos.

## Changes (this working copy only — the v3 patch file in browser_downloads is untouched)

1. `src/timeline.ts` — `SETUP`:
   - BEFORE: `{ ideal: 1.3, min: 0.85, max: 1.9, hookIdeal: 0.9, hookMin: 0.7, vastMin: 1.2 }`
   - AFTER: `{ ideal: 3.0, min: 2.5, max: 3.5, hookIdeal: 1.5, hookMin: 1.2, vastMin: 1.2 }`
   - Effect: a 2.5–3.5s shot holds ONE camera set-up (camera drifts smoothly inside it); only the hook shot gets 2 set-ups (paradox → reaction, ~1.5s in). Shots longer than ~5s still get a second set-up.
2. `src/location3d/stage.ts` — `MOVE`:
   - BEFORE: `10` frames (0.33s flights)
   - AFTER: `24` frames (0.8s flights, existing cubic inOut easing)
   - Effect: every camera flight (between set-ups, and fly transitions between same-place shots) lasts 0.8s so the eye can follow.

## What did NOT change

- No burned captions (Captions.tsx still deleted).
- Ricks gates still apply: motion median ≥10%/s, 0 dead seconds, environment ≥70%, light source + shadow per shot.
- Motion must now come from WITHIN-shot action (camera drift/pushIn/pullOut, acting, props, horse-leg animation, fx) — NOT from cutting. Verify with the gate tool on a real render; if motion fails, add acting/drift, never cuts.
- Story rules: no whip transitions, no panLeft/panRight/orbit/crashZoom/static cameras in G22; transitions are fly (same place), cut (place change), flash (once, the blinding beam — the story's own event).

## G22 story that uses this

- `stories/how-a-mirror-rigged-a-horse-race.json` — 23 shots, 200 words verbatim (Argon), Andrew +22%.
- New location `locations/racetrack.json` (stadium copy minus the ST. LOUIS 1904 sign, low sun in front, rail fences).
