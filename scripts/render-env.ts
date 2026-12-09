// How Chrome draws the 3D locations, and how many tabs render at once.
// One place, so make / locations / stills / the QA proxy all agree.
//
//   BEAN_GL=swangle        force a WebGL backend (angle | swangle | egl | swiftshader | vulkan | angle-egl)
//   BEAN_CONCURRENCY=1     force the number of render tabs
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";

const BACKENDS = ["angle", "swangle", "egl", "swiftshader", "vulkan", "angle-egl"] as const;
export type GlBackend = (typeof BACKENDS)[number];

/** "angle" needs a GPU. A Linux box with no display (CI, a container, a cloud VM) has none, and Chrome cannot start WebGL there, so it gets the software renderer. */
export const glBackend = (): GlBackend => {
  const want = process.env.BEAN_GL;
  if (want) {
    if (!(BACKENDS as readonly string[]).includes(want)) throw new Error(`BEAN_GL must be one of: ${BACKENDS.join(", ")}`);
    return want as GlBackend;
  }
  const headlessLinux = process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  return headlessLinux ? "swangle" : "angle";
};

export const chromiumOptions = (uses3d: boolean) => (uses3d ? { gl: glBackend(), ignoreCertificateErrors: true } : { ignoreCertificateErrors: true }); // the local fontserver (fonts.gstatic.com stand-in) uses a self-signed cert; every render must accept it or the Montserrat fetch times out (E22 v4 stills, 14/11/2026)

/** Chrome wrapper that maps fonts.gstatic.com -> the local fontserver (127.0.0.1:443) and accepts its self-signed cert.
 * /etc/hosts is bind-mounted read-only on this VM, so the mapping cannot live there (lost on the VM reset that also
 * dropped it); every render must use this executable or the Montserrat fetch fails through the egress proxy. */
const wrapperPath = path.resolve(import.meta.dirname, "..", "..", "fontserver", "chrome-wrapper.sh");
export const browserExecutable: string | null = fs.existsSync(wrapperPath)
  ? wrapperPath
  : process.env.CHROME_PATH ?? (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : null);

/** 3D shots share one GPU, so more than two tabs only fight each other. 2D shots scale with the CPU. */
export const renderConcurrency = (uses3d: boolean): number => {
  const forced = Number(process.env.BEAN_CONCURRENCY);
  if (Number.isFinite(forced) && forced >= 1) return Math.floor(forced);
  const cpus = os.cpus().length;
  if (uses3d) return glBackend() === "angle" ? 2 : Math.max(1, Math.min(2, cpus - 1));
  return Math.max(2, Math.min(12, cpus - 2));
};

const root = path.resolve(import.meta.dirname, "..");
/**
 * Builds the project for the renderer into out/.bundle/<process id>, and removes it when the process ends.
 * Left to itself Remotion makes a new temp folder per run and copies public/ into it (over 100 MB with the sound library)
 * and never deletes it: a day of renders fills the temp drive. One folder per process, so two runs never overwrite each other.
 */
let bundlePromise: Promise<string> | undefined;
export const bundleProject = (): Promise<string> => {
  if (bundlePromise) return bundlePromise;
  bundlePromise = buildBundle().catch((e) => { bundlePromise = undefined; throw e; });
  return bundlePromise;
};
const buildBundle = async (): Promise<string> => {
  const home = path.join(root, "out/.bundle"), outDir = path.join(home, String(process.pid));
  fs.mkdirSync(home, { recursive: true });
  for (const old of fs.readdirSync(home)) { // left behind by a run that was killed
    const dir = path.join(home, old);
    let active = false;
    if (/^\d+$/.test(old) && old !== String(process.pid)) {
      try { process.kill(Number(old), 0); active = true; } catch (e) { active = (e as NodeJS.ErrnoException).code === "EPERM"; }
    }
    if (!active && (old === String(process.pid) || Date.now() - fs.statSync(dir).mtimeMs > 6 * 3600 * 1000)) fs.rmSync(dir, { recursive: true, force: true });
  }
  process.once("exit", () => fs.rmSync(outDir, { recursive: true, force: true }));
  return bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public"), outDir });
};
