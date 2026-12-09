// Beanmen Autopilot — Separate Vietnamese SRT Caption Generator (Channel Rule: never burned in!)
// Converts measured TTS word timings from `Timeline` into clean, monotonic SubRip (.srt) cues.

import fs from "node:fs";
import path from "node:path";
import type { Timeline, Word } from "../../src/schema";

type SrtCue = {
  start: number;
  end: number;
  text: string;
};

function formatSrtTime(sec: number): string {
  const clamped = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const totalMs = Math.round(clamped * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const pad3 = (n: number) => String(n).padStart(3, "0");
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(ms)}`;
}

function splitShotWordsToCues(words: Word[], maxWords = 8, maxChars = 44): SrtCue[] {
  if (words.length === 0) return [];
  const cues: SrtCue[] = [];
  let buf: Word[] = [];
  let charLen = 0;

  const flush = () => {
    if (buf.length === 0) return;
    const text = buf
      .map((w) => w.text.trim())
      .filter(Boolean)
      .join(" ")
      .replace(/\s+([,.;:!?])/g, "$1")
      .trim();
    if (text) {
      cues.push({
        start: buf[0].start,
        end: Math.max(buf[buf.length - 1].end, buf[0].start + 0.25),
        text,
      });
    }
    buf = [];
    charLen = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const token = w.text.trim();
    if (!token) continue;
    const nextLen = charLen === 0 ? token.length : charLen + 1 + token.length;
    if (buf.length > 0 && (buf.length >= maxWords || nextLen > maxChars)) {
      flush();
    }
    buf.push(w);
    charLen = charLen === 0 ? token.length : charLen + 1 + token.length;
    const endsClause = /[.!?…]$/.test(token) || (/[,;:]$/.test(token) && buf.length >= 4);
    if (endsClause && i < words.length - 1) {
      flush();
    }
  }
  flush();
  return cues;
}

/** Generates a standards-compliant SubRip (.srt) string from a resolved Beanmen `Timeline`. */
export function generateSrt(timeline: Timeline): string {
  const fps = timeline.fps || 30;
  const maxSec = Math.max(0.5, timeline.durationInFrames / fps);
  const rawCues: SrtCue[] = [];

  for (const shot of timeline.shots) {
    if (shot.words && shot.words.length > 0) {
      rawCues.push(...splitShotWordsToCues(shot.words));
    } else if (shot.say.trim()) {
      rawCues.push({
        start: shot.from / fps,
        end: (shot.from + shot.duration) / fps,
        text: shot.say.trim(),
      });
    }
  }

  // Normalize strictly monotonic, non-overlapping cue intervals
  const lines: string[] = [];
  let prevEnd = 0;
  let index = 1;
  for (let i = 0; i < rawCues.length; i++) {
    const cue = rawCues[i];
    const start = Math.max(prevEnd, Math.min(cue.start, maxSec - 0.1));
    const nextStart = i + 1 < rawCues.length ? rawCues[i + 1].start : maxSec;
    const naturalEnd = Math.min(maxSec, Math.max(cue.end, start + 0.25));
    const end = Math.max(start + 0.1, Math.min(naturalEnd, nextStart > start + 0.1 ? nextStart : naturalEnd));
    lines.push(`${index}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${cue.text}\n`);
    prevEnd = end;
    index++;
  }

  return lines.join("\n");
}

/** Writes the generated `.srt` file atomically to `outPath` and returns the number of cues written. */
export function writeSrtFile(timeline: Timeline, outPath: string): number {
  const srt = generateSrt(timeline);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmp = `${outPath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, srt, "utf8");
  fs.renameSync(tmp, outPath);
  return srt.trim() ? srt.trim().split(/\n\n+/).length : 0;
}
