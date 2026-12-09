// Finds an ffmpeg that has the filters the audio master and the gate checker need, and runs it.
import { execFileSync, spawn } from "node:child_process";

const NEEDED = ["loudnorm", "ebur128", "acompressor", "alimiter", "sidechaincompress"];
let cached: string | null = null;

const usable = (bin: string): boolean => {
  try {
    const filters = execFileSync(bin, ["-hide_banner", "-filters"], { stdio: ["ignore", "pipe", "ignore"] }).toString();
    return NEEDED.every((f) => filters.includes(` ${f} `));
  } catch {
    return false;
  }
};

/** Order: BEAN_FFMPEG, then the one imageio-ffmpeg ships (already in requirements.txt), then whatever is on PATH. */
export const ffmpegPath = (): string => {
  if (cached) return cached;
  const python = process.platform === "win32" ? "python" : "python3";
  const candidates: string[] = [];
  if (process.env.BEAN_FFMPEG) candidates.push(process.env.BEAN_FFMPEG);
  try {
    candidates.push(execFileSync(python, ["-c", "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim());
  } catch { /* the Python side is not installed; PATH may still have one */ }
  candidates.push("ffmpeg");
  for (const c of candidates) if (c && usable(c)) return (cached = c);
  throw new Error(`No usable ffmpeg (needs the filters ${NEEDED.join(", ")}). Run "pip install -r requirements.txt", or put a full ffmpeg build on PATH, or set BEAN_FFMPEG.`);
};

export type FfResult = { stdout: Buffer; stderr: string; code: number };

/** Runs ffmpeg and hands its raw output over in pieces of `size` bytes (one video frame each), so a long video never sits in memory whole. */
export const ffFrames = (args: string[], size: number, each: (frame: Buffer, index: number) => void): Promise<number> =>
  new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath(), args, { stdio: ["ignore", "pipe", "pipe"] });
    let held = Buffer.alloc(0), n = 0;
    const err: Buffer[] = [];
    child.stdout!.on("data", (d: Buffer) => {
      held = held.length ? Buffer.concat([held, d]) : d;
      while (held.length >= size) { each(held.subarray(0, size), n++); held = held.subarray(size); }
    });
    child.stderr!.on("data", (d: Buffer) => err.push(d));
    child.on("error", reject);
    child.on("close", (code) => (code ? reject(new Error(`ffmpeg ${args.slice(0, 8).join(" ")} … exited ${code}:\n${Buffer.concat(err).toString().split("\n").slice(-8).join("\n")}`)) : resolve(n)));
  });

/** Runs ffmpeg and collects everything. `ok` lists exit codes that are not errors; `stdin` is piped in when given. */
export const ff = (args: string[], ok: number[] = [0], stdin?: Buffer): Promise<FfResult> =>
  new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath(), args, { stdio: [stdin ? "pipe" : "ignore", "pipe", "pipe"] });
    const out: Buffer[] = [], err: Buffer[] = [];
    child.stdout!.on("data", (d: Buffer) => out.push(d));
    child.stderr!.on("data", (d: Buffer) => err.push(d));
    child.on("error", reject);
    if (stdin && child.stdin) { child.stdin.on("error", () => { /* ffmpeg closed early; the exit code reports it */ }); child.stdin.end(stdin); }
    child.on("close", (code) => {
      const stderr = Buffer.concat(err).toString();
      if (!ok.includes(code ?? 1)) reject(new Error(`ffmpeg ${args.slice(0, 8).join(" ")} … exited ${code}:\n${stderr.split("\n").slice(-12).join("\n")}`));
      else resolve({ stdout: Buffer.concat(out), stderr, code: code ?? 0 });
    });
  });
