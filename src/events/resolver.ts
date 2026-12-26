import type { SfxCue, Word } from "../schema";
import type { ActionEvent, ResolvedEvent } from "./schema";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9']/g, "");

const tokenize = (s: string) =>
  s
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => norm(w).length > 0);

/**
 * Resolve a word/phrase cue or explicit shot-relative seconds against the real
 * measured TTS word clock (`shotWords`). Throws explicitly if a word cue is missing
 * so misaligned cues never silently fall back to proportional guesses.
 */
export function resolveCueSec(
  shotWords: Word[],
  at: string | number,
  shotStartSec: number,
  minSec = 0,
): { sec: number; matchedWordSec?: number } {
  if (typeof at === "number") return { sec: Math.max(0, at) };
  const target = tokenize(at).map(norm);
  if (!target.length) throw new Error(`empty word cue "${at}"`);

  // Prefer the first match at or after minSec (handles repeated words in one sentence cleanly!)
  let bestIdx = -1;
  let fallbackIdx = -1;
  for (let i = 0; i < shotWords.length; i++) {
    const ok = target.every((w, j) => norm(shotWords[i + j]?.text ?? "") === w);
    if (!ok) continue;
    if (fallbackIdx < 0) fallbackIdx = i;
    const rel = shotWords[i].start - shotStartSec;
    if (rel >= minSec - 0.15) {
      bestIdx = i;
      break;
    }
  }
  const idx = bestIdx >= 0 ? bestIdx : fallbackIdx;
  if (idx < 0) {
    throw new Error(`event cue "${at}" not found in shot word clock`);
  }
  const rel = Math.max(0, shotWords[idx].start - shotStartSec);
  return { sec: rel, matchedWordSec: rel };
}

/** Default prepare and result phase lengths (seconds) by physical action verb. */
function defaultPhaseDurations(action: ActionEvent["action"]): { prep: number; res: number } {
  switch (action) {
    case "pressButton":
      return { prep: 0.45, res: 0.55 };
    case "pickUp":
      return { prep: 0.50, res: 0.50 };
    case "liftToEye":
      return { prep: 0.55, res: 0.45 };
    case "drop":
    case "release":
      return { prep: 0.20, res: 0.65 };
    case "takeOff":
      return { prep: 0.50, res: 0.45 };
    case "throw":
      return { prep: 0.35, res: 1.10 };
    case "pullCollar":
    case "pull":
      return { prep: 0.35, res: 1.25 };
    case "openDoor":
    case "closeDoor":
      return { prep: 0.35, res: 0.85 };
    case "toggleLight":
      return { prep: 0.35, res: 0.65 };
    case "holdAnchor":
    case "grab":
      return { prep: 0.30, res: 0.90 };
    case "walk":
    case "step":
      return { prep: 0.15, res: 1.40 };
    default:
      return { prep: 0.35, res: 0.70 };
  }
}

/** Default sound effects bound to concrete physical contact/result moments. */
function defaultEventSfx(ev: ActionEvent): { contact?: string; impact?: string } {
  switch (ev.action) {
    case "pressButton":
      return { contact: ev.sfx ?? "click", impact: ev.impactSfx ?? (ev.triggerTarget ? "door" : undefined) };
    case "toggleLight":
      return {
        contact: ev.sfx ?? (ev.triggerState === "off" || ev.afterState === "off" ? "whoosh" : "click"),
        impact: ev.impactSfx,
      };
    case "closeDoor":
      return { contact: ev.sfx ?? "door", impact: ev.impactSfx ?? "impact" };
    case "openDoor":
      return { contact: ev.sfx ?? "door", impact: ev.impactSfx };
    case "throw":
      return { contact: ev.sfx ?? "whoosh", impact: ev.impactSfx };
    case "drop":
      return { contact: ev.sfx, impact: ev.impactSfx ?? "pop" };
    case "pickUp":
    case "takeOff":
    case "grab":
    case "pullCollar":
      return { contact: ev.sfx ?? "rustle", impact: ev.impactSfx };
    case "holdAnchor":
      return { contact: ev.sfx ?? "pop", impact: ev.impactSfx };
    case "impact":
      return { contact: ev.sfx ?? "impact", impact: ev.impactSfx };
    default:
      return { contact: ev.sfx, impact: ev.impactSfx };
  }
}

/**
 * Resolve all structured `ActionEvent` items of a shot against the real TTS word clock.
 * Guarantees causal ordering (prepare <= contact <= result <= end) and produces
 * contact-locked SFX cues synced directly to visual physics.
 */
export function resolveShotEvents(
  events: ActionEvent[] | undefined,
  shotWords: Word[],
  shotFromFrame: number,
  shotDurationFrames: number,
  fps: number,
): { resolved: ResolvedEvent[]; sfx: SfxCue[] } {
  if (!events || !events.length) return { resolved: [], sfx: [] };
  const shotStartSec = shotFromFrame / fps;
  const maxFrame = Math.max(1, shotDurationFrames - 1);
  const resolved: ResolvedEvent[] = [];
  const sfx: SfxCue[] = [];
  let cursorSec = 0;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const defaults = defaultPhaseDurations(ev.action);
    const prepDur = ev.prepareSec ?? defaults.prep;
    const resDur = ev.resultSec ?? defaults.res;

    const startHit = resolveCueSec(shotWords, ev.at, shotStartSec, cursorSec);
    let prepareSec: number;
    let contactSec: number;
    let endSec: number;

    if (ev.contactAt !== undefined) {
      const contactHit = resolveCueSec(shotWords, ev.contactAt, shotStartSec, startHit.sec);
      prepareSec = startHit.sec;
      contactSec = Math.max(prepareSec + 0.08, contactHit.sec);
    } else {
      // If only `at` is given on instantaneous verbs (drop, pressButton, toggleLight, throw, impact),
      // land contact RIGHT ON the spoken cue word and start prepare `prepDur` earlier!
      const instantPeak =
        ev.action === "pressButton" ||
        ev.action === "toggleLight" ||
        ev.action === "drop" ||
        ev.action === "release" ||
        ev.action === "throw" ||
        ev.action === "impact";
      if (instantPeak) {
        contactSec = startHit.sec;
        prepareSec = Math.max(0, contactSec - prepDur);
      } else {
        prepareSec = startHit.sec;
        contactSec = prepareSec + prepDur;
      }
    }

    if (ev.endAt !== undefined) {
      const endHit = resolveCueSec(shotWords, ev.endAt, shotStartSec, contactSec);
      endSec = Math.max(contactSec + 0.15, endHit.sec);
    } else {
      endSec = contactSec + resDur;
    }

    // For physical gravity drop from eye level (~1.48m -> 0.05m), free-fall time is sqrt(2*1.43/9.8) = 0.54s
    const resultSec =
      ev.action === "drop"
        ? Math.min(endSec, contactSec + Math.sqrt((2 * 1.42) / Math.max(1, ev.gravity ?? 9.8)))
        : ev.action === "pressButton" && ev.triggerTarget
          ? Math.min(endSec, contactSec + 0.12)
          : endSec;

    const prepareFrame = Math.max(0, Math.min(maxFrame, Math.round(prepareSec * fps)));
    const contactFrame = Math.max(prepareFrame, Math.min(maxFrame, Math.round(contactSec * fps)));
    const resultFrame = Math.max(contactFrame, Math.min(maxFrame, Math.round(resultSec * fps)));
    const endFrame = Math.max(resultFrame, Math.min(maxFrame, Math.round(endSec * fps)));

    let recoilEndFrame: number | undefined;
    if (ev.recoil) {
      const rEndSec =
        ev.recoil.endAt !== undefined
          ? resolveCueSec(shotWords, ev.recoil.endAt, shotStartSec, contactSec).sec
          : Math.min(shotDurationFrames / fps - 0.1, endSec);
      recoilEndFrame = Math.max(contactFrame + 4, Math.min(maxFrame, Math.round(rEndSec * fps)));
    }

    const cueTargetSec = ev.contactAt !== undefined ? contactSec : startHit.sec;
    const actualKeySec = ev.contactAt !== undefined ? contactFrame / fps : (ev.action === "pressButton" || ev.action === "drop" || ev.action === "throw" || ev.action === "impact" ? contactFrame / fps : prepareFrame / fps);
    const syncErrorMs = Math.round(Math.abs(actualKeySec - cueTargetSec) * 1000);

    resolved.push({
      ...ev,
      eventIndex: i,
      prepareFrame,
      contactFrame,
      resultFrame,
      endFrame,
      cueSec: cueTargetSec,
      syncErrorMs,
      recoilEndFrame,
    });

    const sounds = defaultEventSfx(ev);
    if (sounds.contact) {
      sfx.push({ name: sounds.contact, frame: shotFromFrame + contactFrame, volume: 0.52 });
    }
    if (sounds.impact) {
      const impF = ev.action === "pressButton" && ev.triggerTarget ? endFrame : resultFrame;
      sfx.push({ name: sounds.impact, frame: shotFromFrame + impF, volume: 0.55 });
    }
    if (ev.recoil?.grabTarget && recoilEndFrame !== undefined) {
      sfx.push({ name: "pop", frame: shotFromFrame + recoilEndFrame, volume: 0.42 });
    }

    cursorSec = Math.max(cursorSec, contactSec);
  }

  return { resolved, sfx };
}

/**
 * Resolve optional string word cues inside `moves[].at`, `showAt`, `hideAt` so keyframes
 * lock directly onto measured TTS audio timestamps instead of hardcoded guessed seconds.
 */
export function resolveKeyAtSec(
  shotWords: Word[],
  at: string | number,
  shotStartSec: number,
): number {
  return resolveCueSec(shotWords, at, shotStartSec, 0).sec;
}
