#!/usr/bin/env tsx
// v39 Autonomous Multi-File Self-Coding, Patching & Self-Debugging Engine ("Tự Viết Code & Tự Sửa Lỗi")
// Strictly 0-VND, allowlist-sandboxed, static-safety-gated, and 100% atomically rolled back on ANY failure.
//
// Capabilities:
//   1. Multi-file surgical search/replace patching (never blindly overwrites core files!)
//   2. Creates new verified modules: src/extensions/*.tsx (2.5D FX) or scripts/blender/auto_*.py (Blender GLB assets)
//   3. 3-Attempt closed-loop self-debug cycle:
//      apply patch -> staticSafetyScan -> typecheck -> anti-flaw-shield -> npm test
//      If ANY tier fails -> rollback ALL touched files immediately -> feed exact error back to LLM -> retry!
//   4. Full audit trail in state/self-heal-log.json.
//
// Usage:
//   npx tsx scripts/autopilot/self-coder.ts --goal="<fix or feature>" --files="src/extensions/custom-fx.tsx"

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { callFreeLlmWaterfall, extractJsonBlock } from "./research-viral-channels";
import { runAntiFlawShield } from "../qa/anti-flaw-shield";
import { appendHealLog } from "./self-heal-video";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const ALLOWLIST_PATTERNS = [
  /^src\/extensions\/[a-zA-Z0-9_-]+\.(ts|tsx)$/,
  /^src\/fx\/Fx\.tsx$/,
  /^scripts\/blender\/auto_[a-zA-Z0-9_]+\.py$/,
  /^scripts\/autopilot\/(chunk-render|self-heal-video|trend-radar|graphics-coder|evolution-agent|story-critic|post-publish-optimizer|github-ci-healer)\.ts$/,
  /^scripts\/qa\/(visual-pixel-qa|full-gate|anti-flaw-shield)\.ts$/,
  /^locations\/auto_[a-zA-Z0-9_]+\.json$/,
  /^presets\/[a-zA-Z0-9_-]+\.json$/,
  /^src\/location3d\/(Crowd3D\.tsx|lights\.ts|shade\.ts|stage\.ts)$/,
  /^src\/character\/poses\.ts$/,
  /^stories\/auto-[a-zA-Z0-9_-]+\.json$/,
];

const FORBIDDEN_CODE_RULES: Array<{ name: string; re: RegExp }> = [
  { name: "eval", re: /\beval\s*\(/ },
  { name: "new Function", re: /\bnew\s+Function\b/ },
  { name: "Math.random", re: /\bMath\.random\s*\(/ },
  { name: "child_process", re: /\bchild_process\b/ },
  { name: "rmSync/unlinkSync", re: /\b(rmSync|unlinkSync|rmdirSync)\b/ },
  { name: "env/secrets access", re: /\bprocess\.env\b/ },
  { name: "token path access", re: /\/opt\/antigravity\/tokens/ },
  { name: "subprocess shell=True", re: /shell\s*=\s*True/ },
];

export type SurgicalPatch = {
  file: string;
  mode: "replace" | "create";
  target?: string;
  replacement: string;
};

export type SelfCodeResult = {
  ok: boolean;
  attempts: number;
  provider: string;
  appliedFiles: string[];
  error?: string;
};

export function isAllowedPatchPath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (norm.includes("..")) return false;
  return ALLOWLIST_PATTERNS.some((re) => re.test(norm));
}

export function extractAddedLines(target: string, replacement: string): string {
  const existingCounts = new Map<string, number>();
  for (const line of target.split(/\r?\n/)) {
    const key = line.trim();
    existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
  }
  const added: string[] = [];
  for (const line of replacement.split(/\r?\n/)) {
    const key = line.trim();
    const prev = existingCounts.get(key) ?? 0;
    if (prev > 0) {
      existingCounts.set(key, prev - 1);
    } else {
      added.push(line);
    }
  }
  return added.join("\n");
}

export function scanCodeSafety(relPath: string, content: string): string[] {
  const hits: string[] = [];
  if (!isAllowedPatchPath(relPath)) hits.push(`path_outside_allowlist:${relPath}`);
  if (relPath.endsWith(".json")) {
    try {
      JSON.parse(content);
    } catch (e) {
      hits.push(`invalid_json:${String(e).slice(0, 80)}`);
    }
    return hits;
  }
  for (const r of FORBIDDEN_CODE_RULES) {
    if (r.re.test(content)) hits.push(`forbidden_pattern:${r.name}`);
  }
  return hits;
}

export function applyVerifiedPatches(
  patches: SurgicalPatch[],
  verifyFn?: () => { ok: boolean; error?: string },
): { ok: boolean; appliedFiles: string[]; error?: string } {
  const snapshots = new Map<string, string | null>();
  const touched: string[] = [];

  const rollback = () => {
    for (const [abs, prev] of snapshots.entries()) {
      if (prev === null) fs.rmSync(abs, { force: true });
      else fs.writeFileSync(abs, prev, "utf8");
    }
  };

  try {
    if (!patches.length) return { ok: false, appliedFiles: [], error: "empty patch list" };
    for (const p of patches) {
      const norm = p.file.replace(/\\/g, "/").replace(/^\.\//, "");
      if (!isAllowedPatchPath(norm)) {
        rollback();
        return { ok: false, appliedFiles: [], error: `blocked outside allowlist: ${norm}` };
      }
      const abs = path.join(REPO_ROOT, norm);
      if (!snapshots.has(abs)) {
        snapshots.set(abs, fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null);
      }

      let nextContent: string;
      if (p.mode === "create") {
        nextContent = p.replacement;
      } else {
        const cur = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : "";
        if (!p.target || !cur.includes(p.target)) {
          rollback();
          return { ok: false, appliedFiles: [], error: `target snippet not found in ${norm}` };
        }
        nextContent = cur.replace(p.target, p.replacement);
      }

      const safetyTarget =
        p.mode === "replace" && !norm.endsWith(".json")
          ? extractAddedLines(p.target ?? "", p.replacement)
          : nextContent;
      const safety = scanCodeSafety(norm, safetyTarget);
      if (safety.length > 0) {
        rollback();
        return { ok: false, appliedFiles: [], error: `safety check blocked ${norm}: ${safety.join(", ")}` };
      }

      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, nextContent, "utf8");
      if (!touched.includes(norm)) touched.push(norm);
    }

    const check = verifyFn
      ? verifyFn()
      : (() => {
          try {
            execFileSync("npm", ["run", "typecheck"], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 });
            const shield = runAntiFlawShield();
            const failed = shield.checks.filter((c) => !c.pass);
            if (failed.length > 0) {
              return { ok: false, error: `Anti-Flaw Shield failed: ${failed.map((f) => `${f.id}:${f.detail}`).join(" | ")}` };
            }
            execFileSync("npm", ["test"], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 200_000 });
            return { ok: true };
          } catch (e: unknown) {
            const err = e as { stdout?: string; stderr?: string; message?: string };
            const full = `${err.stderr ?? ""}\n${err.stdout ?? ""}\n${err.message ?? ""}`.trim();
            const lines = full.split(/\r?\n/);
            const failChunks: string[] = [];
            for (let i = 0; i < lines.length; i++) {
              if (/^(?:not ok \d+|.*error TS\d+|.*AssertionError|.*ERR_ASSERTION|.*failureType:|.*error:\s)/i.test(lines[i])) {
                failChunks.push(lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 10)).join("\n"));
                i += 9;
              }
            }
            const msg = (failChunks.length > 0 ? failChunks.join("\n---\n") : "") + "\n" + full.slice(-900);
            return { ok: false, error: msg.trim().slice(-2400) };
          }
        })();

    if (!check.ok) {
      rollback();
      return { ok: false, appliedFiles: [], error: check.error ?? "verification failed" };
    }
    return { ok: true, appliedFiles: touched };
  } catch (e) {
    rollback();
    return { ok: false, appliedFiles: [], error: String(e).slice(0, 500) };
  }
}

export async function runSelfCoderLoop(opts: {
  goal: string;
  files: string[];
  initialError?: string;
  maxAttempts?: number;
}): Promise<SelfCodeResult> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const safeFiles = opts.files.filter((f) => isAllowedPatchPath(f));
  if (safeFiles.length === 0) {
    return { ok: false, attempts: 0, provider: "none", appliedFiles: [], error: "no allowlisted files specified" };
  }

  const sysPrompt =
    "Bạn là Autonomous Senior Engineer cho engine hoạt hình 2.5D Remotion+Three.js+Blender. " +
    "Bạn chỉ xuất bản vá phẫu thuật nhỏ gọn (surgical search/replace), KHÔNG bao giờ dùng Math.random(), eval(), child_process, process.env, hay phá hỏng hàm cũ. " +
    'Trả về JSON duy nhất: {"summary":"...","patches":[{"file":"...","mode":"replace|create","target":"exact substring","replacement":"new code"}]}.';

  let lastError = opts.initialError ?? "";
  let lastProvider = "none";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const fileContexts = safeFiles.map((f) => {
      const abs = path.join(REPO_ROOT, f);
      const body = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8").slice(0, 12_000) : "(FILE DOES NOT EXIST YET — use mode:'create')";
      return `=== ${f} ===\n${body}`;
    });

    const userPrompt = [
      `MỤC TIÊU TỰ VIẾT CODE / TỰ SỬA LỖI: ${opts.goal}`,
      lastError ? `\n⚠️ LỖI TỪ LẦN CHẠY TRƯỚC (BẮT BUỘC SỬA DỨT ĐIỂM):\n${lastError}` : "",
      `\nNỘI DUNG FILE HIỆN TẠI:\n${fileContexts.join("\n\n")}`,
    ].join("\n");

    const llm = await callFreeLlmWaterfall(sysPrompt, userPrompt);
    if (!llm) {
      return { ok: false, attempts: attempt, provider: "none", appliedFiles: [], error: "no free LLM key available" };
    }
    lastProvider = llm.provider;

    try {
      const parsed = JSON.parse(extractJsonBlock(llm.text)) as { summary?: string; patches?: SurgicalPatch[] };
      const patches = Array.isArray(parsed.patches) ? parsed.patches : [];
      const res = applyVerifiedPatches(patches);
      appendHealLog({
        kind: "self-code",
        target: safeFiles.join(","),
        ok: res.ok,
        summary: res.ok
          ? `[attempt ${attempt}/${maxAttempts}, ${llm.provider}] ${parsed.summary ?? opts.goal}`
          : `[attempt ${attempt}/${maxAttempts} ROLLED BACK] ${res.error?.slice(0, 200)}`,
      });
      if (res.ok) {
        return { ok: true, attempts: attempt, provider: llm.provider, appliedFiles: res.appliedFiles };
      }
      lastError = res.error ?? "patch failed verification";
    } catch (e) {
      lastError = String(e).slice(0, 400);
    }
  }

  return { ok: false, attempts: maxAttempts, provider: lastProvider, appliedFiles: [], error: lastError };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  const goal = args.find((a) => a.startsWith("--goal="))?.slice("--goal=".length) ?? "";
  const files = (args.find((a) => a.startsWith("--files="))?.slice("--files=".length) ?? "src/extensions/custom-fx.tsx")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!goal) {
    console.error('usage: npx tsx scripts/autopilot/self-coder.ts --goal="..." --files="src/extensions/custom-fx.tsx"');
    process.exit(1);
  }
  runSelfCoderLoop({ goal, files })
    .then((r) => {
      console.log(JSON.stringify(r, null, 2));
      process.exit(r.ok ? 0 : 2);
    })
    .catch((err) => {
      console.error("❌ SELF-CODER ERROR:", err);
      process.exit(1);
    });
}
