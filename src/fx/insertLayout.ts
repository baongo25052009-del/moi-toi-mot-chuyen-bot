// Where an insert card sits in the frame, and how big it is. No drawing here, so the camera planner and the checks can use it too.
//
// A card is text. So it lives inside the safe zone like every sign: the central 860 x 1200 of the frame, clear of the
// right 200 px and the bottom 420 px (theme.SAFE). It hangs from the top edge of that zone; the characters stand under it.
import { H, INSERT_SHARE, SAFE, W, canvasSize, safeZoneFor, type VideoFormat } from "../theme";
import type { Insert } from "../schema";

/**
 * The rows of a `bigtext` card: the title, then the lines. A line too long for big type is set in two rows, broken at the space
 * nearest its middle, instead of being shrunk until it is hard to read.
 */
export const bigRows = (insert: Pick<Insert, "title" | "lines">): { text: string; title: boolean }[] => {
  const rows: { text: string; title: boolean }[] = [];
  [insert.title, ...(insert.lines ?? [])].forEach((l, i) => {
    if (!l) return;
    const limit = i === 0 ? 14 : 20, spaces = [...l].flatMap((ch, k) => (ch === " " ? [k] : []));
    if (l.length <= limit || !spaces.length) { rows.push({ text: l, title: i === 0 }); return; }
    const at = spaces.reduce((best, k) => (Math.abs(k - l.length / 2) < Math.abs(best - l.length / 2) ? k : best), spaces[0]);
    rows.push({ text: l.slice(0, at), title: i === 0 }, { text: l.slice(at + 1), title: i === 0 });
  });
  return rows;
};

/** The size each kind of card is drawn at, in its own units, before it is scaled into the frame. */
export const cardSize = (insert: Pick<Insert, "type" | "title" | "lines">): [number, number] => {
  switch (insert.type) {
    case "document": return [760, Math.min(1040, Math.max(540, 260 + Math.max(3, (insert.lines ?? []).length) * 110))];
    case "phone": return [600, 1200];
    case "chart": return [840, 960];
    case "map": return [880, 940];
    case "counter": return [1000, 500];
    case "bigtext": return [1000, 190 + (bigRows(insert).length - 1) * 150];
    case "versus": return [1010, 500];
    case "timeline": return [880, Math.max(430, 300 + (insert.lines ?? []).length * 150)];
    default: return [880, Math.max(380, 250 + (insert.lines ?? []).length * 130)]; // list: as tall as its lines need
  }
};

const BOB = 10;                                // the card floats a few pixels up and down; that room is kept free above it

/** The card in the frame: its scale, its centre, and the box it covers (pixels of the active frame). */
export const cardBox = (insert: Pick<Insert, "type" | "title" | "lines">, format: VideoFormat = "9:16") => {
  const { w: fw, h: fh } = canvasSize(format);
  const safe = format === "9:16" ? SAFE : safeZoneFor(format);
  const cardArea = fw * fh * INSERT_SHARE * 0.92;
  const [w, h] = cardSize(insert);
  const k = Math.min(1, Math.sqrt(cardArea / (w * h)), (safe.right - safe.left - 2 * BOB) / w, format === "16:9" ? (safe.bottom - safe.top) * 0.42 / h : 1);
  const cw = w * k, ch = h * k, cx = (safe.left + safe.right) / 2, top = safe.top + BOB;
  return { k, cx, cy: top + ch / 2, x0: cx - cw / 2, y0: top - BOB, x1: cx + cw / 2, y1: top + ch + BOB };
};
